import './SightReadingApp.css';

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Tone from 'tone';

import { useUser } from '../contexts/UserContext';
import {
  getDiatonicNotes,
  getNoteDisplayName,
  keyCenters,
} from '../data/keyCenters';
import { getScaleNotes } from '../data/scales';
import { useUserData } from '../hooks/useUserData';
import KeySelectionPanel from './KeySelectionPanel';
import SightReadingPanel from './SightReadingPanel';

type ActiveTab = 'practice' | 'progress' | 'settings';
type ClefType = 'treble' | 'bass' | 'both';
type RangeType = 'pentatonic' | 'one-octave' | 'two-octave';
type AnswerMode = 'singing' | 'typing';

const MELODY_LENGTH = 8;

function SightReadingApp() {
  const [piano, setPiano] = useState<Tone.Sampler | null>(null);
  const [isSamplerLoaded, setIsSamplerLoaded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('practice');

  // Key, clef, and range selection
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set(['C']));
  const [selectedClef, setSelectedClef] = useState<ClefType>('treble');
  const [selectedRange, setSelectedRange] = useState<RangeType>('one-octave');

  // Practice state — melody-based
  const [isPracticeMode, setIsPracticeMode] = useState(false);
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [currentMelody, setCurrentMelody] = useState<string[]>([]);
  // Per-note clef (matters when selectedClef === 'both')
  const [currentMelodyClefs, setCurrentMelodyClefs] = useState<
    Array<'treble' | 'bass'>
  >([]);
  const [score, setScore] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [feedback, setFeedback] = useState('');

  // Answer mode + per-mode state
  const [answerMode, setAnswerMode] = useState<AnswerMode>('singing');
  const [typedAnswer, setTypedAnswer] = useState<string[]>(
    Array(MELODY_LENGTH).fill('')
  );
  const [typingResults, setTypingResults] = useState<Array<boolean | null>>(
    Array(MELODY_LENGTH).fill(null)
  );
  const [typingChecked, setTypingChecked] = useState(false);

  // Progress tracking with user data sync
  const { user } = useUser();
  const { userData, mergeUserData } = useUserData();
  const [practiceSessions, setPracticeSessions] = useState<
    Array<{
      date: string;
      duration: number;
      score: number;
      totalAttempts: number;
      selectedKeys: string[];
      clef: ClefType;
    }>
  >(() => {
    // Load from userData if logged in, otherwise localStorage
    if (user && userData?.sightReadingSessions) {
      return userData.sightReadingSessions as any[];
    }
    const saved = localStorage.getItem('local_sightReadingSessions');
    return saved ? JSON.parse(saved) : [];
  });
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);

  // Sync with userData when it loads
  useEffect(() => {
    if (user && userData?.sightReadingSessions) {
      setPracticeSessions(userData.sightReadingSessions as any[]);
    }
  }, [user, userData]);

  // Save sessions to Firebase or localStorage
  useEffect(() => {
    if (practiceSessions.length > 0) {
      if (user) {
        mergeUserData({ sightReadingSessions: practiceSessions }).catch(
          error => {
            console.error('Error saving sight reading sessions:', error);
          }
        );
      } else {
        localStorage.setItem(
          'local_sightReadingSessions',
          JSON.stringify(practiceSessions)
        );
      }
    }
  }, [practiceSessions, user, mergeUserData]);

  // Initialize Tone.js Sampler
  useEffect(() => {
    const sampler = new Tone.Sampler({
      urls: {
        A0: 'A0.mp3',
        C1: 'C1.mp3',
        'D#1': 'Ds1.mp3',
        'F#1': 'Fs1.mp3',
        A1: 'A1.mp3',
        C2: 'C2.mp3',
        'D#2': 'Ds2.mp3',
        'F#2': 'Fs2.mp3',
        A2: 'A2.mp3',
        C3: 'C3.mp3',
        'D#3': 'Ds3.mp3',
        'F#3': 'Fs3.mp3',
        A3: 'A3.mp3',
        C4: 'C4.mp3',
        'D#4': 'Ds4.mp3',
        'F#4': 'Fs4.mp3',
        A4: 'A4.mp3',
        C5: 'C5.mp3',
        'D#5': 'Ds5.mp3',
        'F#5': 'Fs5.mp3',
        A5: 'A5.mp3',
        C6: 'C6.mp3',
        'D#6': 'Ds6.mp3',
        'F#6': 'Fs6.mp3',
        A6: 'A6.mp3',
        C7: 'C7.mp3',
        'D#7': 'Ds7.mp3',
        'F#7': 'Fs7.mp3',
        A7: 'A7.mp3',
        C8: 'C8.mp3',
      },
      release: 1,
      baseUrl: 'https://tonejs.github.io/audio/salamander/',
      onload: () => {
        console.log('Piano samples loaded successfully');
        setIsSamplerLoaded(true);
      },
    }).toDestination();

    setPiano(sampler);

    return () => {
      sampler.dispose();
    };
  }, []);

  // Initialize audio context for mobile
  const initializeAudio = async () => {
    if (Tone.context.state !== 'running') {
      await Tone.start();
    }
  };

  // Toggle key selection
  const toggleKey = (key: string) => {
    setSelectedKeys(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  // Convert note to audio format (ensure sharps for Tone.js)
  const convertNoteToAudioFormat = (note: string): string => {
    // Mapping from flat to sharp notation for Tone.js compatibility
    const flatToSharp: { [key: string]: string } = {
      Bb: 'A#',
      Eb: 'D#',
      Ab: 'G#',
      Db: 'C#',
      Gb: 'F#',
    };

    // Extract note name and octave
    const match = note.match(/^([A-G][#b]?)(\d+)$/);
    if (!match) return note;

    const [, noteName, octave] = match;
    const sharpNoteName = flatToSharp[noteName] || noteName;

    return `${sharpNoteName}${octave}`;
  };

  // Generate one random note for a given key + clef, honoring selectedRange
  const generateNoteForClef = (
    key: string,
    clef: 'treble' | 'bass'
  ): string => {
    let minOctave: number;
    let maxOctave: number;
    if (clef === 'treble') {
      minOctave = 4;
      maxOctave = selectedRange === 'two-octave' ? 5 : 4;
    } else {
      minOctave = selectedRange === 'two-octave' ? 2 : 3;
      maxOctave = 3;
    }
    const notePool =
      selectedRange === 'pentatonic'
        ? getScaleNotes(key, 'pentatonic-major')
        : getDiatonicNotes(key);
    const randomOctave =
      Math.floor(Math.random() * (maxOctave - minOctave + 1)) + minOctave;
    const randomNote = notePool[Math.floor(Math.random() * notePool.length)];
    const noteName = randomNote.replace(/\d+$/, '');
    return convertNoteToAudioFormat(`${noteName}${randomOctave}`);
  };

  // Build an 8-note melody for the currently-selected key/clef/range
  const buildMelody = (): {
    notes: string[];
    clefs: Array<'treble' | 'bass'>;
    key: string;
  } => {
    const keysArray = Array.from(selectedKeys);
    if (keysArray.length === 0) return { notes: [], clefs: [], key: 'C' };

    // One key per melody for a coherent phrase
    const key = keysArray[Math.floor(Math.random() * keysArray.length)];
    const notes: string[] = [];
    const clefs: Array<'treble' | 'bass'> = [];

    for (let i = 0; i < MELODY_LENGTH; i++) {
      const clefForNote: 'treble' | 'bass' =
        selectedClef === 'both'
          ? Math.random() < 0.5
            ? 'treble'
            : 'bass'
          : selectedClef;
      clefs.push(clefForNote);
      notes.push(generateNoteForClef(key, clefForNote));
    }

    return { notes, clefs, key };
  };

  const resetTyping = () => {
    setTypedAnswer(Array(MELODY_LENGTH).fill(''));
    setTypingResults(Array(MELODY_LENGTH).fill(null));
    setTypingChecked(false);
  };

  // Start practice — generates first melody and starts session timer
  const startPractice = async () => {
    if (selectedKeys.size === 0) return;
    await initializeAudio();
    const { notes, clefs, key } = buildMelody();
    setCurrentMelody(notes);
    setCurrentMelodyClefs(clefs);
    setCurrentKey(key);
    setIsPracticeMode(true);
    setScore(0);
    setTotalAttempts(0);
    setSessionStartTime(Date.now());
    setFeedback('');
    resetTyping();
  };

  // Stop practice — saves session
  const stopPractice = () => {
    setIsPracticeMode(false);
    setCurrentMelody([]);
    setCurrentMelodyClefs([]);
    setFeedback('');
    resetTyping();
    if (piano) piano.releaseAll();

    if (sessionStartTime) {
      const duration = (Date.now() - sessionStartTime) / 1000;
      setPracticeSessions(prev => [
        {
          date: new Date().toISOString(),
          duration,
          score,
          totalAttempts,
          selectedKeys: Array.from(selectedKeys),
          clef: selectedClef,
        },
        ...prev,
      ]);
      setSessionStartTime(null);
    }
  };

  // Generate the next melody (without ending the session)
  const nextMelody = () => {
    const { notes, clefs, key } = buildMelody();
    setCurrentMelody(notes);
    setCurrentMelodyClefs(clefs);
    setCurrentKey(key);
    setFeedback('');
    resetTyping();
  };

  // Play the entire melody sequentially
  const playMelody = async () => {
    if (!piano || currentMelody.length === 0 || isPlaying) return;
    await initializeAudio();
    if (!isSamplerLoaded) return;
    setIsPlaying(true);
    const beatDuration = 0.5; // seconds per note
    currentMelody.forEach((note, idx) => {
      try {
        const audioNote = convertNoteToAudioFormat(note);
        piano.triggerAttackRelease(
          audioNote,
          beatDuration,
          Tone.now() + idx * beatDuration
        );
      } catch (error) {
        console.error('Error scheduling melody note:', error);
      }
    });
    setTimeout(
      () => setIsPlaying(false),
      MELODY_LENGTH * beatDuration * 1000 + 100
    );
  };

  // Singing-mode self-rating
  const markSinging = (correct: boolean) => {
    setTotalAttempts(prev => prev + 1);
    if (correct) {
      setScore(prev => prev + 1);
      setFeedback('✅ Nice work!');
    } else {
      setFeedback('❌ Try again next melody');
    }
    setTimeout(() => {
      setFeedback('');
      nextMelody();
    }, 1000);
  };

  // Typing-mode validation
  const checkTyping = () => {
    if (!currentKey || currentMelody.length === 0) return;
    const results = currentMelody.map((note, idx) => {
      const expected = getNoteDisplayName(note, currentKey)
        .toLowerCase()
        .trim();
      const typed = (typedAnswer[idx] || '').toLowerCase().trim();
      return expected === typed;
    });
    setTypingResults(results);
    setTypingChecked(true);
    const allCorrect = results.every(Boolean);
    setTotalAttempts(prev => prev + 1);
    if (allCorrect) {
      setScore(prev => prev + 1);
      setFeedback('✅ All correct!');
    } else {
      const correctCount = results.filter(Boolean).length;
      setFeedback(`${correctCount}/${MELODY_LENGTH} correct`);
    }
  };

  const updateTypedAnswer = (idx: number, value: string) => {
    setTypedAnswer(prev => {
      const next = [...prev];
      next[idx] = value;
      return next;
    });
  };

  // Reset score
  const resetScore = () => {
    setScore(0);
    setTotalAttempts(0);
    setFeedback('');
  };

  return (
    <div className="App">
      <header className="App-header">
        {/* Navigation Bar */}
        <div className="nav-bar">
          <div className="nav-spacer"></div>
          <Link to="/" className="return-button">
            ← Back to Home
          </Link>
        </div>

        <div className="hero-section">
          <div className="hero-header">
            <h1>🎼 Sight Reading Center</h1>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="tab-navigation">
          <button
            className={`tab-button mobile-only ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            ⚙️ Settings
          </button>
          <button
            className={`tab-button ${activeTab === 'practice' ? 'active' : ''}`}
            onClick={() => setActiveTab('practice')}
          >
            🎯 Practice
          </button>
          <button
            className={`tab-button ${activeTab === 'progress' ? 'active' : ''}`}
            onClick={() => setActiveTab('progress')}
          >
            📊 Progress
          </button>
        </div>

        {activeTab === 'practice' ? (
          <div className="panels-container">
            {/* Desktop: Side-by-side layout */}
            <div className="left-panel desktop-only">
              <KeySelectionPanel
                selectedKeys={selectedKeys}
                onToggleKey={toggleKey}
                disabled={isPracticeMode}
              />

              <div className="range-selection-panel">
                <h2>🎯 Range Selection</h2>
                <div className="range-buttons">
                  <button
                    className={`range-button ${selectedRange === 'pentatonic' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('pentatonic')}
                    disabled={isPracticeMode}
                  >
                    Pentatonic
                  </button>
                  <button
                    className={`range-button ${selectedRange === 'one-octave' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('one-octave')}
                    disabled={isPracticeMode}
                  >
                    One Octave
                  </button>
                  <button
                    className={`range-button ${selectedRange === 'two-octave' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('two-octave')}
                    disabled={isPracticeMode}
                  >
                    Two Octaves
                  </button>
                </div>
              </div>

              <div className="clef-selection-panel">
                <h2>🎼 Clef Selection</h2>
                <div className="clef-buttons">
                  <button
                    className={`clef-button ${selectedClef === 'treble' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('treble')}
                    disabled={isPracticeMode}
                  >
                    Treble Clef
                  </button>
                  <button
                    className={`clef-button ${selectedClef === 'bass' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('bass')}
                    disabled={isPracticeMode}
                  >
                    Bass Clef
                  </button>
                  <button
                    className={`clef-button ${selectedClef === 'both' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('both')}
                    disabled={isPracticeMode}
                  >
                    Both
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile: Show selection panels above practice panel */}
            <div className="left-panel mobile-only">
              <KeySelectionPanel
                selectedKeys={selectedKeys}
                onToggleKey={toggleKey}
                disabled={isPracticeMode}
              />

              <div className="range-selection-panel">
                <h2>🎯 Range Selection</h2>
                <div className="range-buttons">
                  <button
                    className={`range-button ${selectedRange === 'pentatonic' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('pentatonic')}
                    disabled={isPracticeMode}
                  >
                    Pentatonic
                  </button>
                  <button
                    className={`range-button ${selectedRange === 'one-octave' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('one-octave')}
                    disabled={isPracticeMode}
                  >
                    One Octave
                  </button>
                  <button
                    className={`range-button ${selectedRange === 'two-octave' ? 'selected' : ''}`}
                    onClick={() => setSelectedRange('two-octave')}
                    disabled={isPracticeMode}
                  >
                    Two Octaves
                  </button>
                </div>
              </div>

              <div className="clef-selection-panel">
                <h2>🎼 Clef Selection</h2>
                <div className="clef-buttons">
                  <button
                    className={`clef-button ${selectedClef === 'treble' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('treble')}
                    disabled={isPracticeMode}
                  >
                    Treble Clef
                  </button>
                  <button
                    className={`clef-button ${selectedClef === 'bass' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('bass')}
                    disabled={isPracticeMode}
                  >
                    Bass Clef
                  </button>
                  <button
                    className={`clef-button ${selectedClef === 'both' ? 'selected' : ''}`}
                    onClick={() => setSelectedClef('both')}
                    disabled={isPracticeMode}
                  >
                    Both
                  </button>
                </div>
              </div>
            </div>

            {/* Practice Interface - Full width on mobile */}
            <div className="right-panel">
              <SightReadingPanel
                currentKey={currentKey}
                currentMelody={currentMelody}
                currentMelodyClefs={currentMelodyClefs}
                isPracticeMode={isPracticeMode}
                isPlaying={isPlaying}
                score={score}
                totalAttempts={totalAttempts}
                feedback={feedback}
                answerMode={answerMode}
                onAnswerModeChange={setAnswerMode}
                typedAnswer={typedAnswer}
                typingResults={typingResults}
                typingChecked={typingChecked}
                onTypedAnswerChange={updateTypedAnswer}
                onCheckTyping={checkTyping}
                onMarkSinging={markSinging}
                onPlayMelody={playMelody}
                onNextMelody={nextMelody}
                onStartPractice={startPractice}
                onStopPractice={stopPractice}
                onResetScore={resetScore}
                selectedKeys={selectedKeys}
              />
            </div>
          </div>
        ) : activeTab === 'settings' ? (
          <div className="settings-container">
            <div className="settings-panel">
              <h3>General Settings</h3>
              <div className="setting-item">
                <label>Default Clef:</label>
                <select
                  value={selectedClef}
                  onChange={e => setSelectedClef(e.target.value as ClefType)}
                  disabled={isPracticeMode}
                >
                  <option value="treble">Treble Clef</option>
                  <option value="bass">Bass Clef</option>
                  <option value="both">Both</option>
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="progress-container">
            <div className="stats-panel">
              <h3>Practice Statistics</h3>
              {practiceSessions.length === 0 ? (
                <p>No practice sessions yet. Start practicing!</p>
              ) : (
                <div className="stats-list">
                  {practiceSessions.map((session, index) => {
                    const accuracy =
                      session.totalAttempts > 0
                        ? Math.round(
                            (session.score / session.totalAttempts) * 100
                          )
                        : 0;
                    const minutes = Math.floor(session.duration / 60);
                    const seconds = Math.floor(session.duration % 60);
                    return (
                      <div key={index} className="stat-item">
                        <div className="stat-header">
                          <span className="stat-date">
                            {new Date(session.date).toLocaleDateString()}
                          </span>
                          <span className="stat-time">
                            {minutes}m {seconds}s
                          </span>
                        </div>
                        <div className="stat-details">
                          <span>
                            Score: {session.score}/{session.totalAttempts} (
                            {accuracy}%)
                          </span>
                          <span>
                            Keys: {session.selectedKeys.join(', ')} | Clef:{' '}
                            {session.clef}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}

export default SightReadingApp;
