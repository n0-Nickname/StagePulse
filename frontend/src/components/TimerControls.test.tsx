import React, { createRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import TimerControls, { type TimerControlsProps } from './TimerControls';
import { LanguageProvider } from '../context/LanguageContext';
import { createSpeechStore } from '../stores/speechStore';

function buildProps(overrides: Partial<TimerControlsProps> = {}): TimerControlsProps {
  return {
    targetDurationSec: 180,
    elapsedSec: 0,
    remainingSec: 180,
    progressPct: 0,
    timerStatus: 'normal',
    isRunning: false,
    isPaused: false,
    isPro: false,
    onUnlockClick: vi.fn(),
    remainingDisplayRef: createRef<HTMLDivElement>(),
    elapsedDisplayRef: createRef<HTMLSpanElement>(),
    progressBarRef: createRef<HTMLDivElement>(),
    onStart: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onReset: vi.fn(),
    onFinish: vi.fn(),
    onSetTargetDuration: vi.fn(),
    ...overrides,
  };
}

describe('TimerControls Stage Cue (PRO)', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('pt_lang', 'en');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows locked PRO pill for free users, opens unlock modal on click, and never triggers breathing border', () => {
    const store = createSpeechStore();
    const onUnlockClick = vi.fn();

    const { rerender } = render(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: false,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 150,
            remainingSec: 30,
            store,
            onUnlockClick,
          })}
        />
      </LanguageProvider>
    );

    const lockedPill = screen.getByTestId('stage-cue-locked-pill');
    expect(lockedPill).toHaveTextContent('PRO · Stage Cue');
    expect(screen.getByTestId('timer-card').className).not.toContain('stage-cue-breathe');

    fireEvent.click(lockedPill);
    expect(onUnlockClick).toHaveBeenCalledTimes(1);

    act(() => {
      store.patch({ rollingWpm: 180, wpm: 180 });
    });
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: false,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 160,
            remainingSec: 20,
            store,
            onUnlockClick,
          })}
        />
      </LanguageProvider>
    );

    expect(screen.queryByTestId('stage-cue-active-pill')).not.toBeInTheDocument();
    expect(screen.getByTestId('timer-card').className).not.toContain('stage-cue-breathe');
  });

  it('shows armed chip when PRO is active and activates final-30s cue only when totalDuration > 30 and remaining in (0, 30]', () => {
    const store = createSpeechStore();

    const { rerender } = render(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 100,
            remainingSec: 80,
            store,
          })}
        />
      </LanguageProvider>
    );

    expect(screen.getByTestId('stage-cue-armed-chip')).toHaveTextContent('PRO · Stage Cue armed');
    expect(screen.getByTestId('timer-card').className).not.toContain('stage-cue-breathe');

    // Enters final 30s
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 150,
            remainingSec: 30,
            store,
          })}
        />
      </LanguageProvider>
    );

    expect(screen.getByTestId('stage-cue-active-pill')).toHaveTextContent('PRO · Final 30s — wrap up');
    expect(screen.getByTestId('timer-card').className).toContain('stage-cue-breathe');

    // Guard: totalDuration <= 30 does not trigger final-30s
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 30,
            elapsedSec: 5,
            remainingSec: 25,
            store,
          })}
        />
      </LanguageProvider>
    );

    expect(screen.queryByTestId('stage-cue-active-pill')).not.toBeInTheDocument();
    expect(screen.getByTestId('stage-cue-armed-chip')).toBeInTheDocument();
  });

  it('triggers fast-pace cue after >=8s above 165 WPM, prioritizes it over final-30s, and resets on drop or pause', () => {
    const store = createSpeechStore();
    act(() => {
      store.patch({ rollingWpm: 172, wpm: 170 });
    });

    const { rerender } = render(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 10,
            remainingSec: 170,
            store,
          })}
        />
      </LanguageProvider>
    );

    // 7s elapsed since WPM > 165 -> still armed
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 17,
            remainingSec: 163,
            store,
          })}
        />
      </LanguageProvider>
    );
    expect(screen.getByTestId('stage-cue-armed-chip')).toBeInTheDocument();

    // 8s elapsed since WPM > 165 -> fast pace triggers
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 18,
            remainingSec: 25,
            store,
          })}
        />
      </LanguageProvider>
    );

    // Fast pace has priority over final 30s
    expect(screen.getByTestId('stage-cue-active-pill')).toHaveTextContent(
      'PRO · Fast pace — slow down slightly'
    );
    expect(screen.getByTestId('timer-card').className).toContain('stage-cue-breathe');

    // Dropping WPM <= 165 clears fast-pace (falls back to final 30s here)
    act(() => {
      store.patch({ rollingWpm: 150, wpm: 150 });
    });
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: true,
            targetDurationSec: 180,
            elapsedSec: 19,
            remainingSec: 24,
            store,
          })}
        />
      </LanguageProvider>
    );
    expect(screen.getByTestId('stage-cue-active-pill')).toHaveTextContent('PRO · Final 30s — wrap up');

    // Pausing disables active cues and returns to armed chip
    rerender(
      <LanguageProvider>
        <TimerControls
          {...buildProps({
            isPro: true,
            isRunning: false,
            isPaused: true,
            targetDurationSec: 180,
            elapsedSec: 19,
            remainingSec: 24,
            store,
          })}
        />
      </LanguageProvider>
    );
    expect(screen.getByTestId('stage-cue-armed-chip')).toBeInTheDocument();
    expect(screen.getByTestId('timer-card').className).not.toContain('stage-cue-breathe');
  });
});
