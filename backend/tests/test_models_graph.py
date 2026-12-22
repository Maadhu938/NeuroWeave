import json
import unittest
from types import SimpleNamespace as Row
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import numpy as np
from groq import AsyncGroq

from app.services import embedding, graph, ingestion, llm, retrieval


class ModelTests(unittest.IsolatedAsyncioTestCase):
    def test_embedding_dimensions_and_norms(self):
        row = [1.0] * 384
        for data in (row, [row], [[row]]):
            result = embedding.normalize_vectors(data, 1)
            self.assertAlmostEqual(float(np.linalg.norm(result[0])), 1.0)
        for data in (None, [], [row, row], [row[:128]], [[0]*384], [[float("nan")]*384]):
            with self.assertRaises(embedding.EmbeddingError):
                embedding.normalize_vectors(data, 1)

    async def test_bge_contract(self):
        def handler(request):
            self.assertTrue(request.url.path.endswith("/BAAI/bge-small-en-v1.5/pipeline/feature-extraction"))
            self.assertEqual(json.loads(request.content)["inputs"], ["a", "b"])
            return httpx.Response(200, json=[[1]*384, [2]*384])
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch.object(embedding, "settings", Row(hf_api_key="test", embedding_model="BAAI/bge-small-en-v1.5")), \
             patch.object(embedding.httpx, "AsyncClient", return_value=client):
            self.assertEqual(len(await embedding.embed_batch(["a", "b"])), 2)

    async def test_groq_sdk_contract(self):
        def handler(request):
            body = json.loads(request.content)
            self.assertEqual(body["reasoning_effort"], "low")
            self.assertEqual(body["response_format"]["type"], "json_object")
            self.assertIn("Last topic", body["messages"][-1]["content"])
            return httpx.Response(200, json={"choices": [{"message": {"role": "assistant",
                "content": json.dumps({"concepts": ["Last topic"], "links": []})}}]})
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            client = AsyncGroq(api_key="test", http_client=http, max_retries=0)
            with patch.object(llm, "_client", client), patch.object(llm, "settings",
                    Row(groq_api_key="test", groq_model="openai/gpt-oss-120b")):
                result = await llm.extract_graph("word " * 1500 + "Last topic")
                self.assertEqual(result["concepts"], ["Last topic"])

    async def test_all_sections_and_no_unsupported_labels(self):
        async def extract(text):
            return {"concepts": ["CPU", "cpu", "Cache", "Invented"], "links": []}
        with patch.object(ingestion, "extract_graph", extract):
            labels, _ = await ingestion.analyse("CPU. " + "word " * 5000 + "Cache.", set())
            self.assertEqual(set(labels), {"cpu", "cache"})

    def test_evidence_and_direction(self):
        text = "Cache is part of a CPU."
        item = {"source":"Cache", "target":"CPU", "quote":text, "relation":"part_of"}
        result = {"concepts":["cache", "CPU"], "links":[item, item]}
        labels, links = ingestion.grounded(result, text)
        self.assertEqual(len(links), 1)
        self.assertFalse(ingestion.grounded(result, "CPU and cache")[1])
        a, b = [Row(id=i, label=x, content=text) for i,x in enumerate(labels)]
        edge = Row(source_id=0,target_id=1,weight=1,relation_type="part_of")
        adj = graph.build_adjacency([a,b], [edge,edge])
        self.assertEqual(adj["0"], {"1":"part of"})
        self.assertEqual(adj["1"], {"0":"includes"})

    def test_recover_links_without_vectors(self):
        nodes = [Row(id=i, label=name, content="Flutter uses Dart for training.")
                 for i, name in enumerate(["Flutter", "Dart", "AI"])]
        adj = graph.build_adjacency(nodes, [])
        graph.connect_isolated(nodes, adj)
        self.assertEqual(adj["0"], {"1": "mentioned with"})
        self.assertFalse(adj["2"])

    def test_recover_semantic_neighbours_only_above_threshold(self):
        nodes = [Row(id=i, label=name, content=name, embedding=vec)
                 for i, (name, vec) in enumerate([
                     ("Dart", [1., 0.]), ("Flutter", [.99, .01]), ("History", [0., 1.])
                 ])]
        adj = graph.build_adjacency(nodes, [])
        graph.connect_isolated(nodes, adj)
        self.assertEqual(adj["0"]["1"], "similar to")
        self.assertFalse(adj["2"])

    def test_multiple_semantic_neighbours(self):
        nodes = [Row(id=i, label="Topic" + str(i), content="", embedding=[1., 0.]) for i in range(8)]
        adj = graph.build_adjacency(nodes, [])
        graph.connect_isolated(nodes, adj)
        self.assertEqual(len(adj["0"]), 7)
        self.assertTrue(all(len(adj[str(n.id)]) <= 7 for n in nodes))

    def test_long_sentence_and_multiple_shared_links(self):
        names = ["Flutter", "Dart", "Widgets", "State", "Hive", "Provider", "Routing"]
        content = "Background " * 40 + "Flutter uses Dart and Widgets."
        nodes = [Row(id=i, label=name, content=content) for i, name in enumerate(names)]
        adj = graph.build_adjacency(nodes, [])
        graph.connect_isolated(nodes, adj)
        self.assertEqual(set(adj["0"]), {"1", "2"})
        self.assertFalse(adj["4"])
        self.assertIn("Flutter", graph.shared_sentence(nodes[0], nodes[1]))

    def test_dense_legacy_graph_is_pruned(self):
        nodes = [Row(id=i, label="Topic"+str(i), content="shared text") for i in range(10)]
        edges = [Row(source_id=a.id,target_id=b.id,relation_type="related_to",weight=.49)
                 for a in nodes for b in nodes]
        self.assertFalse(graph.build_adjacency(nodes, edges))
        for n in nodes:
            n.content = " ".join(x.label for x in nodes)
        adj = graph.build_adjacency(nodes, edges)
        self.assertTrue(adj)
        self.assertLessEqual(max(map(len, adj.values())), 3)

    async def test_bge_failure_keeps_keyword_lookup_scoped(self):
        db = AsyncMock()
        db.execute.return_value = MagicMock()
        db.execute.return_value.fetchall.return_value = []
        with patch.object(retrieval, "embed_single", side_effect=embedding.EmbeddingError("offline")):
            await retrieval.search_similar(db, "What is a CPU?", "alice")
        self.assertEqual(db.execute.await_count, 1)
        self.assertEqual(db.execute.await_args.args[1]["uid"], "alice")
        self.assertEqual(db.execute.await_args.args[1]["terms"], ["%cpu%"])

    async def test_offline_extraction_warns(self):
        warnings = set()
        with patch.object(ingestion, "extract_graph", side_effect=RuntimeError):
            labels, _ = await ingestion.analyse("Memory Management is a topic.", warnings)
        self.assertIn("memory management", labels)
        self.assertTrue(warnings)
