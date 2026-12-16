import React from 'react';

import { getNoteDisplayName } from '../data/keyCenters';

type ClefType = 'treble' | 'bass' | 'both';
type AnswerMode = 'singing' | 'typing';

interface SightReadingPanelProps {
  currentKey: string | null;
  currentMelody: string[];
  currentMelodyClefs: Array<'treble' | 'bass'>;
  isPracticeMode: boolean;
  isPlaying: boolean;
  score: number;
  totalAttempts: number;
  feedback: string;

  answerMode: AnswerMode;
  onAnswerModeChange: (m: AnswerMode) => void;

  typedAnswer: string[];
  typingResults: Array<boolean | null>;
  typingChecked: boolean;
  onTypedAnswerChange: (idx: number, value: string) => void;
  onCheckTyping: () => void;
  onMarkSinging: (correct: boolean) => void;

  onPlayMelody: () => void;
  onNextMelody: () => void;
  onStartPractice: () => void;
  onStopPractice: () => void;
  onResetScore: () => void;
  selectedKeys: Set<string>;
}

// Steps from C0 in diatonic order (ignores accidentals — same letter = same line)
const LETTER_STEP: Record<string, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

// Vertical position of a note in diatonic steps from the bottom staff line.
// Treble bottom line = E4 (step 30). Bass bottom line = G2 (step 18).
const noteToStaffPosition = (note: string, clef: 'treble' | 'bass'): number => {
  const match = note.match(/^([A-G])[#b]?(\d+)$/);
  if (!match) return 0;
  const letter = match[1];
  const octave = parseInt(match[2], 10);
  const stepFromC0 = octave * 7 + LETTER_STEP[letter];
  const bottomLine = clef === 'treble' ? 30 : 18;
  return stepFromC0 - bottomLine;
};

// Returns the ledger-line positions (in step units) needed for a note position
const ledgerLinesFor = (position: number): number[] => {
  const lines: number[] = [];
  if (position < 0) {
    for (let p = -2; p >= position; p -= 2) lines.push(p);
  } else if (position > 8) {
    for (let p = 10; p <= position; p += 2) lines.push(p);
  }
  return lines;
};

const accidentalGlyph = (note: string): string => {
  if (note.includes('#')) return '♯';
  if (note.includes('b')) return '♭';
  return '';
};

const STEP_PX = 12; // vertical px per diatonic step
const STAFF_BOTTOM_PX = 24; // offset of the bottom staff line from container bottom
const NOTE_START_LEFT = 80; // px offset for first note (after clef)
const NOTE_SPACING = 50; // px between notes

const SightReadingPanel: React.FC<SightReadingPanelProps> = ({
  currentKey,
  currentMelody,
  currentMelodyClefs,
  isPracticeMode,
  isPlaying,
  score,
  totalAttempts,
  feedback,
  answerMode,
  onAnswerModeChange,
  typedAnswer,
  typingResults,
  typingChecked,
  onTypedAnswerChange,
  onCheckTyping,
  onMarkSinging,
  onPlayMelody,
  onNextMelody,
  onStartPractice,
  onStopPractice,
  onResetScore,
  selectedKeys,
}) => {
  const accuracy =
    totalAttempts > 0 ? Math.round((score / totalAttempts) * 100) : 0;

  // For "both" clef melodies we render two staves; otherwise one.
  const usesBothClefs =
    currentMelodyClefs.includes('treble') &&
    currentMelodyClefs.includes('bass');

  const renderStaff = (clef: 'treble' | 'bass') => {
    const containerWidth =
      NOTE_START_LEFT + NOTE_SPACING * MELODY_LENGTH_FALLBACK(currentMelody);
    return (
      <div className="staff" style={{ minWidth: `${containerWidth}px` }}>
        <div className="staff-lines">
          {[0, 1, 2, 3, 4].map(line => (
            <div key={line} className="staff-line"></div>
          ))}
        </div>
        <div className="clef-symbol">{clef === 'treble' ? '𝄞' : '𝄢'}</div>

        {currentMelody.map((note, idx) => {
          // Skip notes that don't belong to this staff (mixed-clef case)
          if (usesBothClefs && currentMelodyClefs[idx] !== clef) return null;

          const position = noteToStaffPosition(note, clef);
          const bottomPx = STAFF_BOTTOM_PX + position * STEP_PX;
          const leftPx = NOTE_START_LEFT + idx * NOTE_SPACING;
          const ledgers = ledgerLinesFor(position);
          const accidental = accidentalGlyph(note);

          return (
            <React.Fragment key={`${clef}-${idx}`}>
              {ledgers.map(lp => (
                <div
                  key={`ledger-${idx}-${lp}`}
                  className="ledger-line"
                  style={{
                    bottom: `${STAFF_BOTTOM_PX + lp * STEP_PX}px`,
                    left: `${leftPx - 6}px`,
                  }}
                />
              ))}
              <div
                className="melody-note"
                style={{ bottom: `${bottomPx}px`, left: `${leftPx}px` }}
              >
                {accidental && (
                  <span className="note-accidental">{accidental}</span>
                )}
                <div className="note-head"></div>
              </div>
              <div className="note-index-label" style={{ left: `${leftPx}px` }}>
                {idx + 1}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div className="sight-reading-panel">
      <h2>🎼 Sight Reading Practice</h2>

      {/* Score Display */}
      {isPracticeMode && (
        <div className="score-display">
          <div className="score-item">
            <span className="score-label">Score:</span>
            <span className="score-value">
              {score}/{totalAttempts}
            </span>
          </div>
          <div className="score-item">
            <span className="score-label">Accuracy:</span>
            <span className="score-value">{accuracy}%</span>
          </div>
        </div>
      )}

      {/* Answer Mode Toggle */}
      {isPracticeMode && (
        <div className="answer-mode-toggle">
          <button
            className={`mode-toggle-button ${answerMode === 'singing' ? 'active' : ''}`}
            onClick={() => onAnswerModeChange('singing')}
          >
            🎤 Singing
          </button>
          <button
            className={`mode-toggle-button ${answerMode === 'typing' ? 'active' : ''}`}
            onClick={() => onAnswerModeChange('typing')}
          >
            ⌨️ Typing
          </button>
        </div>
      )}

      {/* Staff Display */}
      {isPracticeMode && currentMelody.length > 0 && (
        <div className="staff-container melody-staff">
          {usesBothClefs ? (
            <>
              {renderStaff('treble')}
              <div className="staff-gap" />
              {renderStaff('bass')}
            </>
          ) : (
            renderStaff(currentMelodyClefs[0] || 'treble')
          )}
        </div>
      )}

      {/* Feedback */}
      {feedback && (
        <div
          className={`feedback ${feedback.includes('✅') ? 'correct' : feedback.includes('❌') ? 'incorrect' : 'neutral'}`}
        >
          {feedback}
        </div>
      )}

      {/* Mode-specific answer UI */}
      {isPracticeMode && currentMelody.length > 0 && (
        <div className="answer-section">
          {answerMode === 'singing' ? (
            <div className="singing-controls">
              <p className="answer-help">
                Sing the melody. Use Play to hear it, then rate yourself.
              </p>
              <div className="singing-buttons">
                <button
                  className="control-button play-button"
                  onClick={onPlayMelody}
                  disabled={isPlaying}
                >
                  {isPlaying ? '🔊 Playing…' : '▶ Play Melody'}
                </button>
                <button
                  className="control-button correct-button"
                  onClick={() => onMarkSinging(true)}
                  disabled={isPlaying}
                >
                  ✅ Got It
                </button>
                <button
                  className="control-button incorrect-button"
                  onClick={() => onMarkSinging(false)}
                  disabled={isPlaying}
                >
                  ❌ Missed
                </button>
              </div>
            </div>
          ) : (
            <div className="typing-controls">
              <p className="answer-help">
                Type each note (e.g., C, F#, Bb). Press Check when done.
              </p>
              <div className="typing-inputs">
                {currentMelody.map((note, idx) => {
                  const result = typingResults[idx];
                  const cls = typingChecked
                    ? result
                      ? 'typing-input correct'
                      : 'typing-input incorrect'
                    : 'typing-input';
                  return (
                    <div key={idx} className="typing-input-wrapper">
                      <span className="typing-index">{idx + 1}</span>
                      <input
                        type="text"
                        className={cls}
                        value={typedAnswer[idx]}
                        onChange={e => onTypedAnswerChange(idx, e.target.value)}
                        maxLength={2}
                        disabled={typingChecked}
                        autoCapitalize="characters"
                        spellCheck={false}
                      />
                      {typingChecked && !result && currentKey && (
                        <span className="typing-correct-answer">
                          {getNoteDisplayName(note, currentKey)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="typing-buttons">
                {!typingChecked ? (
                  <button
                    className="control-button check-button"
                    onClick={onCheckTyping}
                    disabled={typedAnswer.some(v => !v.trim())}
                  >
                    ✓ Check
                  </button>
                ) : (
                  <button
                    className="control-button play-button"
                    onClick={onPlayMelody}
                    disabled={isPlaying}
                  >
                    {isPlaying ? '🔊 Playing…' : '▶ Play Melody'}
                  </button>
                )}
                <button
                  className="control-button next-button"
                  onClick={onNextMelody}
                  disabled={isPlaying}
                >
                  ⏭ Next Melody
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Practice Controls */}
      <div className="practice-controls">
        {!isPracticeMode ? (
          <button
            className="control-button start-button"
            onClick={onStartPractice}
            disabled={selectedKeys.size === 0 || isPlaying}
          >
            ▶ Start Practice
          </button>
        ) : (
          <div className="practice-controls-row">
            <button
              className="control-button stop-button"
              onClick={onStopPractice}
            >
              ⏹ Stop
            </button>
            <button
              className="control-button reset-button"
              onClick={onResetScore}
            >
              🔄 Reset Score
            </button>
          </div>
        )}
      </div>

      {/* Help Text */}
      {!isPracticeMode && (
        <div className="help-text">
          {selectedKeys.size === 0 && (
            <p>Select at least one key to start practicing.</p>
          )}
        </div>
      )}
    </div>
  );
};

// Returns melody length for width calc, defaulting to 8 when empty (avoids zero-width staff)
function MELODY_LENGTH_FALLBACK(melody: string[]): number {
  return melody.length > 0 ? melody.length : 8;
}

// Currently unused but kept for the (rare) "both" mixed case — silences lint
// (the ClefType import path is retained for parity with the parent).
export type { ClefType };

export default SightReadingPanel;
