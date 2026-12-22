"""PDF and text ingestion → chunking → concept extraction → graph building."""

import asyncio
import logging
import re
from collections import Counter
from fastapi import HTTPException
from typing import List, Tuple

import fitz  # PyMuPDF
from sqlalchemy import select, text as sql
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.preferences import preferences_for
from app.models.models import KnowledgeNode, KnowledgeEdge, UploadRecord
from app.services.embedding import embed_batch, cosine_similarity, EmbeddingError
from app.services.llm import extract_graph, provider_error


def extract_text_from_pdf(file_bytes: bytes) -> str:
    with fitz.open(stream=file_bytes, filetype="pdf") as doc:
        pages = [page.get_text() for page in doc]
    return "\n".join(pages)


def extract_text_from_docx(file_bytes: bytes) -> str:
    import io
    from docx import Document
    doc = Document(io.BytesIO(file_bytes))
    return "\n".join(p.text for p in doc.paragraphs)


logger = logging.getLogger("neuroweave.ingestion")
RELATIONS = {"part_of", "depends_on", "example_of", "is_a", "uses"}


def clean(value):
    return " ".join(value.split()) if isinstance(value, str) else ""


def key(value):
    return clean(value).casefold()


def contains(label, passage):
    return bool(label and re.search(r"(?<!\w)" + re.escape(label) + r"(?!\w)", passage))


def fallback_labels(passage):
    # Prefer headings, definitions and repeated technical phrases over arbitrary prefixes.
    candidates = []
    for line in passage.splitlines():
        title = re.split(r":|\s+(?:is|are|means|refers to)\s+", line.strip(" \t#*-"), maxsplit=1)[0]
        if 2 <= len(title) <= 65 and len(title.split()) <= 6 and not title.endswith((".", "?", "!")):
            candidates.append(title)
    candidates.extend(re.findall(r"\b[A-Z][\w-]+(?: [A-Z][\w-]+){1,4}\b|\b[A-Z]{2,10}\b", passage))
    words = re.findall(r"\b[A-Za-z][A-Za-z-]{4,}\b", passage.lower())
    candidates.extend(word for word, n in Counter(words).most_common(30)
                      if n > 1 and word not in {"these","those","which","there","their","about","where","would","could","using"})
    return list(dict.fromkeys(candidates))[:12]


def grounded(result, passage):
    source = key(passage)
    labels = {}
    for raw in result["concepts"][:20]:
        label = clean(raw)
        if 2 <= len(label) <= 100 and contains(key(label), source):
            labels.setdefault(key(label), label)
    links = {}
    for item in (result.get("links") or []) if isinstance(result.get("links"), list) else []:
        if not isinstance(item, dict):
            continue
        a, b = key(item.get("source")), key(item.get("target"))
        quote, relation = key(item.get("quote")), key(item.get("relation"))
        if (a != b and a in labels and b in labels and relation in RELATIONS and
                0 < len(quote) <= 500 and quote in source and contains(a, quote) and contains(b, quote)):
            links.setdefault(frozenset((a, b)), (a, b, relation))
    return labels, links


async def analyse(text, warnings):
    # Bound parallel requests and retain local extraction for sections that time out.
    sections = [text[max(0, i-200):i+12000] for i in range(0, len(text), 12000)]
    slots = asyncio.Semaphore(2)
    failed = asyncio.Event()

    async def section(passage):
        async with slots:
            if not failed.is_set():
                try:
                    labels, links = grounded(await extract_graph(passage), passage)
                    if labels:
                        return labels, links
                except Exception as exc:
                    logger.warning("Concept extraction unavailable: %s", provider_error(exc))
                    failed.set()
        return None

    tasks = [asyncio.create_task(section(part)) for part in sections]
    try:
        await asyncio.wait(tasks, timeout=45)
    finally:
        for task in tasks:
            if not task.done():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    groups, links = [], {}
    for part, task in zip(sections, tasks):
        result = None if task.cancelled() else task.result()
        if not result:
            warnings.add("Some topics were identified using keywords.")
            result = grounded({"concepts": fallback_labels(part)}, part)
        groups.append(list(result[0].items()))
        links.update(result[1])
    # Round-robin selection keeps later sections represented in long documents.
    labels = {}
    for rank in range(max(map(len, groups), default=0)):
        for group in groups:
            if rank < len(group):
                labels.setdefault(*group[rank])
    if len(labels) > 60:
        warnings.add("Showing up to 60 concepts sampled across this document.")
    return dict(list(labels.items())[:60]), links


def snippets(text, labels):
    sentences = [clean(part) for part in re.split(r"(?<=[.!?])\s+|\n+", text) if part.strip()]
    results = {}
    for name in labels:
        pattern = re.compile(r"(?<!\w)" + re.escape(name) + r"(?!\w)")
        parts = []
        for sentence in sentences:
            match = pattern.search(sentence.casefold())
            if match:
                start = max(0, match.start()-180)
                parts.append(sentence[start:start+600])
            if len(parts) >= 6:
                break
        if not parts:
            flat = clean(text)
            pos = max(0, flat.casefold().find(name)-160)
            parts = [flat[pos:pos+550]]
        results[name] = "\n".join(dict.fromkeys(parts))
    return results


async def vectors_for(labels, evidence, warnings):
    result = {}
    names = list(labels)
    for i in range(0, len(names), 12):
        batch = names[i:i+12]
        try:
            vectors = await embed_batch([f"{labels[n]}: {evidence[n][:640]}" for n in batch])
        except EmbeddingError as exc:
            logger.warning("Embedding unavailable: %s", exc)
            warnings.add("Some topics are searchable by keyword only.")
            break
        result.update(zip(batch, vectors))
    return result


def candidate_links(labels, links, evidence, vectors):
    # A high vector score by itself does not establish a factual relationship.
    choices = []
    names = list(labels)
    for i, a in enumerate(names):
        for b in names[i+1:]:
            explicit = links.get(frozenset((a,b)))
            if explicit:
                choices.append((1.0, *explicit))
                continue
            same_sentence = any(len(line) <= 1200 and contains(a, key(line)) and contains(b, key(line))
                                for line in (evidence[a] + "\n" + evidence[b]).splitlines())
            score = cosine_similarity(vectors[a], vectors[b]) if a in vectors and b in vectors else 0
            if same_sentence:
                choices.append((max(.6, score), a, b, "mentioned_with"))
            elif score >= .82 and key(evidence[a]) != key(evidence[b]):
                choices.append((score, a, b, "similar_to"))
    degree = Counter()
    for weight, a, b, relation in sorted(choices, key=lambda item: (item[3] in RELATIONS, item[0]), reverse=True):
        if relation not in RELATIONS and max(degree[a], degree[b]) >= 7:
            continue
        degree.update([a, b])
        yield a, b, relation, round(min(weight, 1.0), 3)


async def ingest_text(db: AsyncSession, text: str, filename: str | None = None,
                      user_id: str | None = None, warnings=None) -> Tuple[List[str], int]:
    warnings = warnings if warnings is not None else set()
    if not text.strip() or len(text) > 500_000:
        raise HTTPException(422, "Provide readable text up to 500,000 characters. Split larger files into sections.")
    labels, links = await analyse(text, warnings)
    if not labels:
        raise HTTPException(422, "No grounded concepts found. Try a clearer document or paste the text.")
    evidence = snippets(text, labels)
    vectors = {}
    try:
        vectors = await asyncio.wait_for(vectors_for(labels, evidence, warnings), timeout=38)
    except asyncio.TimeoutError:
        logger.warning("Embedding timed out")
        warnings.add("Some topics are searchable by keyword only.")

    # Serialize simultaneous uploads for this account before matching labels and pairs.
    await db.execute(sql("SELECT pg_advisory_xact_lock(hashtext(:uid))"), {"uid": user_id or ""})
    existing = (await db.execute(select(KnowledgeNode).where(KnowledgeNode.user_id == user_id))).scalars().all()
    index = {key(n.label): n for n in existing}
    nodes = {}
    for name, label in labels.items():
        node = index.get(name)
        if node is None:
            node = KnowledgeNode(label=label, category=_infer_category(label), user_id=user_id)
            db.add(node)
        if name in vectors or node.content != evidence[name]:
            node.embedding = vectors.get(name)
        node.content = evidence[name]
        nodes[name] = node
    await db.flush()

    edge_count = 0
    if not user_id or (await preferences_for(db, user_id)).smartConnections:
        ids = [n.id for n in nodes.values()]
        edges = (await db.execute(select(KnowledgeEdge).where(
            KnowledgeEdge.user_id == user_id, KnowledgeEdge.source_id.in_(ids),
            KnowledgeEdge.target_id.in_(ids)))).scalars().all()
        pairs = {frozenset((e.source_id, e.target_id)): e for e in edges}
        for a, b, relation, weight in candidate_links(labels, links, evidence, vectors):
            start, end = nodes[a].id, nodes[b].id
            edge = pairs.get(frozenset((start, end)))
            if edge is None:
                edge = KnowledgeEdge(user_id=user_id)
                db.add(edge)
                edge_count += 1
            elif edge.relation_type in RELATIONS and relation not in RELATIONS:
                continue
            edge.source_id, edge.target_id = start, end
            edge.weight, edge.relation_type = weight, relation

    db.add(UploadRecord(filename=filename, source_type="file" if filename else "text",
                        concepts_extracted=len(nodes), relationships_found=edge_count, user_id=user_id))
    await db.commit()
    return [n.label for n in nodes.values()], edge_count


def _infer_category(label: str) -> str:
    """Rule-based category inference with broader keyword matching."""
    label_lower = label.lower()

    categories = {
        "Science": ["physics", "chemistry", "biology", "quantum", "atom", "cell",
                    "molecule", "gene", "dna", "electron", "force", "energy",
                    "photon", "wave", "thermodynamics", "entropy", "reaction",
                    "organism", "evolution", "ecology", "neuroscience"],
        "Mathematics": ["math", "algebra", "calculus", "geometry", "equation",
                        "theorem", "integral", "derivative", "matrix", "vector",
                        "probability", "statistics", "linear", "trigonometry",
                        "logarithm", "polynomial", "graph theory"],
        "Computer Science": ["algorithm", "data structure", "programming", "code",
                             "software", "computer", "network", "api", "java",
                             "flutter", "dart", "android", "ios", "python", "javascript", "react", "database", "sql",
                             "oop", "object oriented", "class", "inheritance",
                             "polymorphism", "encapsulation", "abstraction",
                             "function", "variable", "loop", "array", "linked list",
                             "tree", "sorting", "searching", "hash", "stack",
                             "queue", "compiler", "operating system", "thread",
                             "memory management", "pointer", "interface",
                             "html", "css", "web", "frontend", "backend",
                             "machine learning", "deep learning", "neural network",
                             "ai", "artificial intelligence", "tensorflow",
                             "pytorch", "model", "training", "classification"],
        "History": ["history", "war", "civilization", "empire", "revolution",
                    "ancient", "medieval", "colonial", "independence", "dynasty"],
        "Literature": ["literature", "poetry", "novel", "author", "narrative",
                       "fiction", "drama", "shakespeare", "genre"],
        "Business": ["business", "marketing", "economics", "finance", "management",
                     "accounting", "investment", "strategy", "entrepreneurship"],
        "Psychology": ["psychology", "cognition", "behavior", "perception",
                       "memory", "learning theory", "motivation", "emotion"],
        "Languages": ["grammar", "vocabulary", "syntax", "language", "linguistics",
                      "english", "spanish", "french", "german", "hindi"],
    }

    for cat, keywords in categories.items():
        for kw in keywords:
            if contains(kw, label_lower):
                return cat
    return "General"
