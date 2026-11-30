import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DictionaryPage from './DictionaryPage';
import { LanguageProvider } from '../context/LanguageContext';

const mockOpenSlotModal = vi.fn();
const authState = {
  user: { id: 1, email: 'pro@stagepulse.dev', is_pro: true },
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: authState.user,
    openSlotModal: mockOpenSlotModal,
  }),
}));

const mockGetFillerDictionary = vi.fn();
const mockUpdateFillerDictionary = vi.fn();

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client');
  return {
    ...actual,
    getFillerDictionary: (...args: unknown[]) => mockGetFillerDictionary(...args),
    updateFillerDictionary: (...args: unknown[]) => mockUpdateFillerDictionary(...args),
  };
});

describe('DictionaryPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('pt_lang', 'en');
    vi.clearAllMocks();
    authState.user = { id: 1, email: 'pro@stagepulse.dev', is_pro: true };
  });

  it('shows PRO unlock card for free users', () => {
    authState.user = { id: 2, email: 'free@stagepulse.dev', is_pro: false };

    render(
      <MemoryRouter>
        <LanguageProvider>
          <DictionaryPage />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('filler-dict-locked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Upgrade to PRO/i }));
    expect(mockOpenSlotModal).toHaveBeenCalledTimes(1);
  });

  it('loads, adds, and removes custom filler words for PRO users', async () => {
    mockGetFillerDictionary.mockResolvedValueOnce({ words: ['like'] });
    mockUpdateFillerDictionary
      .mockResolvedValueOnce({ words: ['like', 'basically'] })
      .mockResolvedValueOnce({ words: ['basically'] });

    render(
      <MemoryRouter>
        <LanguageProvider>
          <DictionaryPage />
        </LanguageProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('like')).toBeInTheDocument());

    const input = screen.getByLabelText(/Custom filler word or phrase/i);
    fireEvent.change(input, { target: { value: 'basically' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => expect(screen.getByText('basically')).toBeInTheDocument());
    expect(mockUpdateFillerDictionary).toHaveBeenCalledWith(['like', 'basically']);

    fireEvent.click(screen.getByRole('button', { name: /Remove like/i }));
    await waitFor(() => expect(screen.queryByText('like')).not.toBeInTheDocument());
  });
});
