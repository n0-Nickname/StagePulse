import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SessionSummaryModal from './SessionSummaryModal';
import { LanguageProvider } from '../context/LanguageContext';

const mockOpenSlotModal = vi.fn();
const authState = {
  user: { id: 1, email: 'test@example.com', is_pro: false },
  openSlotModal: mockOpenSlotModal,
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

const baseSummary = {
  targetDurationSec: 180,
  actualDurationSec: 170,
  wordCount: 380,
  wpm: 134,
  pauseCount: 2,
  totalPauseSec: 3.4,
  estimationMethod: 'speech_api' as const,
  fillerCount: 3,
  fillerBreakdown: { like: 2, um: 1 },
  userFillerWords: ['like', 'um'],
  pacingTimeline: [
    { sec: 10, wpm: 0 },
    { sec: 20, wpm: 140 },
  ],
  transcript: 'Hello like everyone this is like a test.',
  score: 88,
  verdict: 'Strong pacing overall.',
  defaultTitle: 'Practice Presentation',
};

describe('SessionSummaryModal', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('pt_lang', 'en');
    vi.clearAllMocks();
    authState.user.is_pro = false;
  });

  it('returns null when closed or summary is missing', () => {
    const { container } = render(
      <LanguageProvider>
        <SessionSummaryModal isOpen={false} onClose={() => {}} onSave={() => {}} summary={baseSummary} />
      </LanguageProvider>
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders PRO lock overlay when not PRO and opens slot modal on click, supports Escape close', () => {
    const onClose = vi.fn();
    render(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          onClose={onClose}
          onSave={vi.fn()}
          summary={baseSummary}
          saveError="Save failed"
        />
      </LanguageProvider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Save failed');
    fireEvent.click(screen.getByRole('button', { name: /Unlock PRO/i }));
    expect(mockOpenSlotModal).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders pacing curve, filler words, annotated transcript for PRO users and submits title/notes', () => {
    authState.user.is_pro = true;
    const onSave = vi.fn();
    const { rerender } = render(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          onClose={vi.fn()}
          onSave={onSave}
          summary={baseSummary}
          isSaving={false}
        />
      </LanguageProvider>
    );

    expect(screen.getByText(/×2/)).toBeInTheDocument();
    const transcriptMarks = document.querySelectorAll('mark');
    expect(transcriptMarks).toHaveLength(2);
    expect(transcriptMarks[0]?.textContent).toBe('like');
    const titleInput = screen.getByLabelText(/Presentation title/i);
    const notesInput = screen.getByLabelText(/Notes/i);

    fireEvent.change(titleInput, { target: { value: '  Board Pitch  ' } });
    fireEvent.change(notesInput, { target: { value: '  Strong finish  ' } });
    const formEl = titleInput.closest('form');
    if (formEl) fireEvent.submit(formEl);

    expect(onSave).toHaveBeenCalledWith({
      title: 'Board Pitch',
      notes: 'Strong finish',
    });

    // Empty title falls back to defaultTitle & empty notes to null; also test uk lang, undefined fillerBreakdown, & isSaving Escape
    localStorage.setItem('pt_lang', 'uk');
    rerender(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          onClose={vi.fn()}
          onSave={onSave}
          summary={{
            ...baseSummary,
            fillerCount: 0,
            fillerBreakdown: {} as typeof baseSummary.fillerBreakdown,
            userFillerWords: [],
            pacingTimeline: [],
            transcript: 'Ну це типу тест',
            score: undefined as unknown as number,
            defaultTitle: '',
          }}
          isSaving={true}
        />
      </LanguageProvider>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Enter' });
    const nextTitleInput = screen.getByLabelText(/Presentation title/i);
    const nextNotesInput = screen.getByLabelText(/Notes/i);
    fireEvent.change(nextTitleInput, { target: { value: '   ' } });
    fireEvent.change(nextNotesInput, { target: { value: '' } });
    const nextFormEl = nextTitleInput.closest('form');
    if (nextFormEl) fireEvent.submit(nextFormEl);
    expect(onSave).toHaveBeenLastCalledWith({
      title: 'Practice Presentation',
      notes: null,
    });
  });

  it('displays em-dash score and neutral verdict for short/silent sessions (<10s or 0 words)', () => {
    render(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          onClose={vi.fn()}
          onSave={vi.fn()}
          summary={{
            ...baseSummary,
            actualDurationSec: 5,
            wordCount: 12,
            score: 30,
          }}
        />
      </LanguageProvider>
    );

    expect(screen.getByTestId('summary-score-value')).toHaveTextContent('—/100');
    expect(screen.getByTestId('summary-verdict-text')).toHaveTextContent(
      'Not enough speech to score — speak a few phrases into the mic.'
    );
  });

  it('renders highlighted transcript preview and copies formatted report with 2s feedback', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          onClose={vi.fn()}
          onSave={vi.fn()}
          summary={baseSummary}
        />
      </LanguageProvider>
    );

    expect(screen.getByTestId('summary-transcript-preview')).toBeInTheDocument();

    const copyBtn = screen.getByTestId('copy-report-btn');
    expect(copyBtn).toHaveTextContent('Copy report');

    await vi.waitFor(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0]?.[0] as string;
    expect(copiedText).toContain('Q3 Product Pitch');
    expect(copiedText).toContain('88/100');
    expect(copiedText).toContain('134 wpm');
    expect(copiedText).toContain('Hello um world basically');
    expect(copyBtn).toHaveTextContent('Copied');

    vi.advanceTimersByTime(2000);
    await vi.waitFor(() => {
      expect(copyBtn).toHaveTextContent('Copy report');
    });
    vi.useRealTimers();
  });

  it('renders read-only title and notes and hides Save button when viewOnly is true', () => {
    render(
      <LanguageProvider>
        <SessionSummaryModal
          isOpen={true}
          viewOnly={true}
          onClose={vi.fn()}
          summary={{
            ...baseSummary,
            notes: 'Keep eye contact on slide 3',
          }}
        />
      </LanguageProvider>
    );

    expect(screen.getByTestId('summary-readonly-meta')).toHaveTextContent('Q3 Product Pitch');
    expect(screen.getByTestId('summary-readonly-meta')).toHaveTextContent('Keep eye contact on slide 3');
    expect(screen.queryByLabelText(/Presentation title/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save session/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('copy-report-btn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Close/i })).toBeInTheDocument();
  });
});
