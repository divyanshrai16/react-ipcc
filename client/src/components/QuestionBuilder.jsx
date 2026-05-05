import React, { useState } from 'react';

export default function QuestionBuilder({ onQuestionsChange }) {
  const [questions, setQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState({
    type: 'mcq_single',
    text: '',
    marks: 1,
    options: ['', ''],
    testcases: [{ input: '', output: '' }],
  });

  const addQuestion = () => {
    // Fallback: try reading DOM inputs when React controlled state wasn't updated
    let questionText = newQuestion.text;
    try {
      if (!questionText || !questionText.trim()) {
        const el = document.querySelector('textarea[placeholder*="Enter question"]');
        if (el && el.value) questionText = el.value;
      }
    } catch (e) {
      // ignore DOM access errors
    }

    if (!questionText || !questionText.trim()) {
      alert('Please enter question text');
      return;
    }

    const questionObj = {
      id: `new-${Date.now()}`,
      question_text: questionText,
      question_type: newQuestion.type,
      marks: parseInt(newQuestion.marks),
    };

    if (newQuestion.type === 'mcq_single' || newQuestion.type === 'mcq_multiple') {
      // fallback to DOM option inputs if needed
      let opts = Array.isArray(newQuestion.options) ? newQuestion.options.filter((o) => o.trim()) : [];
      if (opts.length < 2) {
        try {
          const optsArea = document.querySelector('div[aria-label="Options"]') || Array.from(document.querySelectorAll('div')).find(d => d.innerText && d.innerText.includes('Options'));
          if (optsArea) {
            const inputs = Array.from(optsArea.querySelectorAll('input[type="text"]'));
            const vals = inputs.map(i => i.value && String(i.value).trim()).filter(Boolean);
            if (vals.length) opts = vals;
          }
        } catch (e) {}
      }
      if (opts.length < 2) {
        alert('Add at least 2 options');
        return;
      }

      // Normalize correct options: if none selected for single-choice, default first option
      let correct = Array.isArray(newQuestion.correctOptions) ? newQuestion.correctOptions.filter(c => String(c).trim()) : [];
      if (correct.length === 0) {
        try {
          // try to read checked inputs in DOM
          const optsArea = Array.from(document.querySelectorAll('div')).find(d => d.innerText && d.innerText.includes('Options'));
          if (optsArea) {
            const checkbox = optsArea.querySelector('input[type="checkbox"], input[type="radio"]');
            if (checkbox) {
              // find sibling input value
              const parent = checkbox.closest('div');
              const textInput = parent && parent.querySelector('input[type="text"]');
              if (textInput && textInput.value) correct = [textInput.value];
            }
          }
        } catch (e) {}
      }
      if (correct.length === 0 && newQuestion.type === 'mcq_single') {
        correct = [opts[0]];
      }

      questionObj.options = opts.map((text) => ({
        text,
        is_correct: correct.includes(text),
      }));
    } else if (newQuestion.type === 'coding') {
      if (newQuestion.testcases.some(tc => !tc.input.trim() || !tc.output.trim())) {
        alert('Fill all test case fields');
        return;
      }
      questionObj.testcases = newQuestion.testcases.map((tc, idx) => ({
        input: tc.input,
        output: tc.output,
        is_hidden: idx > 0, // Hide all but first testcase
      }));
    }

    setQuestions([...questions, questionObj]);
    setNewQuestion({
      type: 'mcq_single',
      text: '',
      marks: 1,
      options: ['', ''],
      testcases: [{ input: '', output: '' }],
      correctOptions: [],
    });

    onQuestionsChange([...questions, questionObj]);
  };

  const removeQuestion = (id) => {
    const filtered = questions.filter(q => q.id !== id);
    setQuestions(filtered);
    onQuestionsChange(filtered);
  };

  return (
    <div className="space-y-4 bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold text-sm">📝 Add Questions</h3>
        <span className="text-xs bg-[#a78bfa] text-white px-2 py-1 rounded">
          {questions.length} question{questions.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Question Type Selector */}
      <div>
        <label className="text-xs font-bold mb-2 block">Question Type</label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { value: 'mcq_single', label: '🔘 MCQ Single', desc: 'One right answer' },
            { value: 'mcq_multiple', label: '☑️ Multiple', desc: 'Multiple right' },
            { value: 'coding', label: '💻 Coding', desc: 'Code + Test' },
          ].map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setNewQuestion({ ...newQuestion, type: opt.value })}
              className={`text-xs p-2 rounded border-2 transition-all ${
                newQuestion.type === opt.value
                  ? 'border-[#a78bfa] bg-[rgba(167,139,250,.15)]'
                  : 'border-[var(--border)] hover:border-[#a78bfa]'
              }`}
            >
              <div className="font-bold">{opt.label}</div>
              <div className="text-[10px] text-[var(--muted)]">{opt.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Question Text */}
      <div>
        <label className="text-xs font-bold mb-1 block">Question Text</label>
        <textarea
          rows="2"
          placeholder="Enter question..."
          value={newQuestion.text}
          onChange={(e) => setNewQuestion({ ...newQuestion, text: e.target.value })}
          className="w-full bg-[var(--surface)] border border-[var(--border)] rounded px-3 py-2 text-xs text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
        />
      </div>

      {/* Marks */}
      <div>
        <label className="text-xs font-bold mb-1 block">Marks</label>
        <input
          type="number"
          min="1"
          max="100"
          value={newQuestion.marks}
          onChange={(e) => setNewQuestion({ ...newQuestion, marks: e.target.value })}
          className="w-full bg-[var(--surface)] border border-[var(--border)] rounded px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[#a78bfa]"
        />
      </div>

      {/* MCQ Options */}
      {(newQuestion.type === 'mcq_single' || newQuestion.type === 'mcq_multiple') && (
        <div>
          <label className="text-xs font-bold mb-2 block">Options</label>
          <div className="space-y-2">
            {newQuestion.options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type={newQuestion.type === 'mcq_single' ? 'radio' : 'checkbox'}
                  name="correct"
                  checked={newQuestion.correctOptions?.includes(opt) || false}
                  onChange={(e) => {
                    if (newQuestion.type === 'mcq_single') {
                      setNewQuestion({
                        ...newQuestion,
                        correctOptions: e.target.checked ? [opt] : [],
                      });
                    } else {
                      const curr = newQuestion.correctOptions || [];
                      setNewQuestion({
                        ...newQuestion,
                        correctOptions: e.target.checked
                          ? [...curr, opt]
                          : curr.filter(o => o !== opt),
                      });
                    }
                  }}
                  className="w-4 h-4"
                />
                <input
                  type="text"
                  placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                  value={opt}
                  onChange={(e) => {
                    const newOpts = [...newQuestion.options];
                    newOpts[idx] = e.target.value;
                    setNewQuestion({ ...newQuestion, options: newOpts });
                  }}
                  className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded px-2 py-1 text-xs text-[var(--text)] focus:outline-none focus:border-[#a78bfa]"
                />
                {newQuestion.options.length > 2 && (
                  <button
                    onClick={() => {
                      const newOpts = newQuestion.options.filter((_, i) => i !== idx);
                      setNewQuestion({ ...newQuestion, options: newOpts });
                    }}
                    className="text-[#ff4f6a] hover:opacity-70 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setNewQuestion({
                  ...newQuestion,
                  options: [...newQuestion.options, ''],
                })
              }
              className="text-xs text-[#a78bfa] hover:opacity-70 font-bold"
            >
              + Add option
            </button>
          </div>
        </div>
      )}

      {/* Coding TestCases */}
      {newQuestion.type === 'coding' && (
        <div>
          <label className="text-xs font-bold mb-2 block">Test Cases</label>
          <div className="space-y-2">
            {newQuestion.testcases.map((tc, idx) => (
              <div key={idx} className="border border-[var(--border)] rounded p-2 space-y-1">
                <div className="text-[10px] text-[var(--muted)] font-bold">
                  Test Case {idx + 1} {idx > 0 ? '(Hidden)' : '(Visible)'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--muted)]">Input</label>
                    <textarea
                      rows="2"
                      placeholder="Input"
                      value={tc.input}
                      onChange={(e) => {
                        const newTc = [...newQuestion.testcases];
                        newTc[idx].input = e.target.value;
                        setNewQuestion({ ...newQuestion, testcases: newTc });
                      }}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded px-2 py-1 text-xs text-[var(--text)] font-mono focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--muted)]">Expected Output</label>
                    <textarea
                      rows="2"
                      placeholder="Output"
                      value={tc.output}
                      onChange={(e) => {
                        const newTc = [...newQuestion.testcases];
                        newTc[idx].output = e.target.value;
                        setNewQuestion({ ...newQuestion, testcases: newTc });
                      }}
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded px-2 py-1 text-xs text-[var(--text)] font-mono focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setNewQuestion({
                  ...newQuestion,
                  testcases: [...newQuestion.testcases, { input: '', output: '' }],
                })
              }
              className="text-xs text-[#a78bfa] hover:opacity-70 font-bold"
            >
              + Add test case
            </button>
          </div>
        </div>
      )}

      {/* Add button */}
      <button
        type="button"
        onClick={addQuestion}
        className="w-full py-2 bg-gradient-to-r from-[#a78bfa] to-[#7c3aed] text-white rounded text-xs font-bold hover:opacity-90 transition-all"
      >
        ➕ Add Question
      </button>

      {/* Questions List */}
      {questions.length > 0 && (
        <div className="border-t border-[var(--border)] pt-4 space-y-2">
              {questions.map((q) => (
            <div
              key={q.id}
              className="p-2 bg-[var(--surface)] border border-[var(--border)] rounded text-xs flex items-start justify-between"
            >
              <div className="flex-1">
                <div className="font-bold flex items-center gap-2">
                  {q.question_type === 'mcq_single' && '🔘'}
                  {q.question_type === 'mcq_multiple' && '☑️'}
                  {q.question_type === 'coding' && '💻'}
                  {q.question_text.substring(0, 40)}...
                </div>
                <div className="text-[var(--muted)] mt-1">
                  {q.marks} marks {q.options && `• ${q.options.length} options`}
                  {q.testcases && `• ${q.testcases.length} test cases`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeQuestion(q.id)}
                className="text-[#ff4f6a] hover:opacity-70 font-bold"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
