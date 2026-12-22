import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LottieIcon } from '@/components/AnimatedIcons';
import { getQuiz, submitReview, type ReviewResult, type QuizQuestion } from '@/lib/api';

interface ReviewQuizProps {
  concept: string;
  strength: number;
  onClose: () => void;
  onComplete?: (newStrength: number) => void;
}

export function ReviewQuiz({ concept, strength, onClose, onComplete }: ReviewQuizProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [questionCount, setQuestionCount] = useState(5);
  const [started, setStarted] = useState(false);

  const [quizError, setQuizError] = useState('');
  const startQuiz = () => {
    setQuizError('');
    setStarted(true);
    setLoading(true);
    setCurrentQ(0);
    setSelected(null);
    setAnswered(false);
    setCorrectCount(0);
    setFinished(false);
    setResult(null);
    getQuiz(concept, questionCount)
      .then((data) => setQuestions(data.questions))
      .catch(() => {
        setQuestions([]);
        setQuizError('We could not prepare this quiz. Please try again later.');
      })
      .finally(() => setLoading(false));
  };

  const question = questions[currentQ];
  const isCorrect = selected === question?.correctIndex;

  const handleSelect = (idx: number) => {
    if (answered) return;
    setSelected(idx);
    setAnswered(true);
    if (idx === question.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    if (currentQ + 1 < questions.length) {
      setCurrentQ((q) => q + 1);
      setSelected(null);
      setAnswered(false);
    } else {
      handleFinish();
    }
  };

  const handleFinish = async () => {
    setFinished(true);
    setSubmitting(true);
    const score = questions.length > 0 ? correctCount / questions.length : 0;
    try {
      const result = await submitReview(concept, score);
      if (!result.success || !Number.isFinite(result.newStrength)) throw new Error();
      setResult(result);
      onComplete?.(result.newStrength);
    } catch {
      setResult(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        onClick={(e) => { if (!submitting && e.target === e.currentTarget) onClose(); }}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className="glass-panel-strong rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/15">
                <div className="w-5 h-5">
                  <LottieIcon name="brain" size={20} />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">Review: {concept}</h3>
                <p className="text-xs text-muted-foreground">Current strength: {result?.newStrength ?? strength}%</p>
              </div>
            </div>
            <button disabled={submitting} onClick={onClose} className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors">
              <div className="w-5 h-5">
                <LottieIcon name="x" size={20} />
              </div>
            </button>
          </div>

          <div className="p-5">
            {/* Question Count Selection */}
            {!started && (
              <div className="space-y-5 py-4">
                <p className="text-sm text-muted-foreground text-center">Choose how many questions you'd like</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[3, 5, 7, 10].map((n) => (
                    <button
                      key={n}
                      onClick={() => setQuestionCount(n)}
                      className={`px-4 py-2 rounded-lg border text-sm font-medium transition-all ${
                        questionCount === n
                          ? 'bg-gradient-to-r from-primary to-accent text-white border-transparent'
                          : 'border-primary/25 text-muted-foreground hover:border-primary hover:text-foreground'
                      }`}
                    >
                      {n} Questions
                    </button>
                  ))}
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={startQuiz}
                  className="w-full py-3 bg-gradient-to-r from-primary to-accent text-white rounded-lg font-medium"
                >
                  Start Quiz
                </motion.button>
              </div>
            )}

            {/* Loading */}
            {started && loading && (
              <div className="flex flex-col items-center gap-3 py-12">
              <div className="w-10 h-10">
                <LottieIcon name="loading" size={40} />
              </div>
                <span className="text-sm text-muted-foreground">Generating quiz…</span>
              </div>
            )}

            {/* No questions */}
            {started && !loading && questions.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <p role="alert">{quizError || 'Could not generate questions for this concept.'}</p>
                <button onClick={startQuiz} className="mr-4 text-primary underline">Retry</button>
                <button disabled={submitting} onClick={onClose} className="mt-4 px-4 py-2 bg-primary/15 text-primary rounded-lg text-sm">
                  Close
                </button>
              </div>
            )}

            {/* Quiz in progress */}
            {started && !loading && !finished && question && (
              <div className="space-y-5">
                {/* Progress */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-1.5 bg-[rgba(255,255,255,0.1)] rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-gradient-to-r from-primary to-accent"
                      animate={{ width: `${((currentQ + (answered ? 1 : 0)) / questions.length) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {currentQ + 1} / {questions.length}
                  </span>
                </div>

                {/* Question */}
                <p className="text-foreground text-base leading-relaxed">{question.question}</p>

                {/* Options */}
                <div className="space-y-2.5">
                  {question.options.map((opt, idx) => {
                    let borderColor = 'border-border';
                    let bg = 'bg-primary/5';

                    if (answered) {
                      if (idx === question.correctIndex) {
                        borderColor = 'border-[#30CFFB]';
                        bg = 'bg-[rgba(48,207,251,0.1)]';
                      } else if (idx === selected) {
                        borderColor = 'border-[#FF4D6D]';
                        bg = 'bg-[rgba(255,77,109,0.1)]';
                      }
                    } else if (idx === selected) {
                      borderColor = 'border-primary';
                      bg = 'bg-primary/15';
                    }

                    return (
                      <motion.button
                        key={idx}
                        whileHover={!answered ? { scale: 1.01, x: 4 } : {}}
                        whileTap={!answered ? { scale: 0.99 } : {}}
                        onClick={() => handleSelect(idx)}
                        disabled={answered}
                        className={`w-full text-left rounded-lg p-3.5 border ${borderColor} ${bg} transition-all flex items-center gap-3`}
                      >
                        <span className="w-7 h-7 rounded-full border border-primary/25 flex items-center justify-center text-xs text-muted-foreground flex-shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-sm text-foreground">{opt}</span>
                        {answered && idx === question.correctIndex && (
                          <div className="w-5 h-5 ml-auto flex-shrink-0">
                            <LottieIcon name="check" size={20} />
                          </div>
                        )}
                        {answered && idx === selected && idx !== question.correctIndex && (
                          <div className="w-5 h-5 ml-auto flex-shrink-0">
                            <LottieIcon name="x" size={20} />
                          </div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                {/* Explanation */}
                {answered && question.explanation && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3 rounded-lg border text-sm ${
                      isCorrect
                        ? 'bg-[rgba(48,207,251,0.05)] border-[rgba(48,207,251,0.2)] text-[#30CFFB]'
                        : 'bg-[rgba(255,77,109,0.05)] border-[rgba(255,77,109,0.2)] text-destructive'
                    }`}
                  >
                    <span className="font-semibold">{isCorrect ? 'Correct! ' : 'Incorrect. '}</span>
                    <span className="text-foreground">{question.explanation}</span>
                  </motion.div>
                )}

                {/* Next */}
                {answered && (
                  <motion.button
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleNext}
                    className="w-full py-3 bg-gradient-to-r from-primary to-accent text-white rounded-lg flex items-center justify-center gap-2"
                  >
                    {currentQ + 1 < questions.length ? (
                      <>
                        Next Question 
                        <div className="w-4 h-4">
                          <LottieIcon name="arrowRight" size={16} />
                        </div>
                      </>
                    ) : (
                      <>
                        Finish Review 
                        <div className="w-4 h-4">
                          <LottieIcon name="check" size={16} />
                        </div>
                      </>
                    )}
                  </motion.button>
                )}
              </div>
            )}

            {/* Results */}
            {finished && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center space-y-5 py-4"
              >
                <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                  <span className="text-3xl font-bold text-foreground">
                    {questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0}%
                  </span>
                </div>

                <div>
                  <h4 className="text-xl font-semibold text-foreground mb-1">Review Complete!</h4>
                  <p className="text-sm text-muted-foreground">
                    You got {correctCount} out of {questions.length} correct
                  </p>
                </div>

                {submitting ? (
                  <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <div className="w-4 h-4">
                      <LottieIcon name="loading" size={16} />
                    </div>
                    Updating strength…
                  </div>
                ) : result !== null ? (
                  <div className="bg-[rgba(48,207,251,0.1)] border border-[rgba(48,207,251,0.2)] rounded-lg p-4">
                    <p className="text-sm text-muted-foreground mb-1">Updated Memory Strength</p>
                    <div className="flex items-center justify-center gap-3">
                      <span className="text-muted-foreground line-through">{result.previousStrength ?? strength}%</span>
                      <div className="w-4 h-4">
                        <LottieIcon name="arrowRight" size={16} />
                      </div>
                      <span className="text-2xl font-bold text-[#30CFFB]">{result.newStrength}%</span>
                    </div>
                    {result.nextReviewAt && <p className="mt-3 text-sm">
                      Next review <time className="font-semibold" dateTime={result.nextReviewAt}>
                        {new Date(result.nextReviewAt).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}
                      </time>
                    </p>}
                  </div>
                ) : <p role="alert">Could not confirm your review was saved. Check your planner before retrying.</p>}

                <div className="flex gap-3">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={submitting}
                    onClick={() => {
                      setStarted(false);
                      setFinished(false);
                      setCurrentQ(0);
                      setSelected(null);
                      setAnswered(false);
                      setCorrectCount(0);
                      setQuestions([]);
                    }}
                    className="flex-1 py-3 border border-primary/25 text-primary rounded-lg flex items-center justify-center gap-2"
                  >
                    <div className="w-4 h-4">
                      <LottieIcon name="refresh" size={16} />
                    </div> Retry
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={submitting} onClick={onClose}
                    className="flex-1 py-3 bg-gradient-to-r from-primary to-accent text-white rounded-lg"
                  >
                    Done
                  </motion.button>
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
