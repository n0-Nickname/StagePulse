import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage';
import { LanguageProvider } from '../context/LanguageContext';
import type { UserProfile } from '../types/domain';

const authState: { user: UserProfile | null; loading: boolean } = {
  user: null,
  loading: false,
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}));

function renderLanding() {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <LandingPage />
      </LanguageProvider>
    </MemoryRouter>
  );
}

describe('LandingPage', () => {
  beforeEach(() => {
    localStorage.clear();
    authState.user = null;
  });

  it('renders semantic landmarks, Ukrainian default copy, 4 Bento cards with mouse spotlight, and single header Log In CTA', () => {
    renderLanding();

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getByText(/32МБ клієнтський Rust\/WASM нейронний рушій мовлення/i)).toBeInTheDocument();
    const firstCard = screen.getByText(/Локальне Rust\/WASM нейронне розпізнавання/i).closest('article');
    expect(firstCard).not.toBeNull();
    if (firstCard) {
      fireEvent.mouseMove(firstCard, { clientX: 120, clientY: 60 });
      expect(firstCard.style.getPropertyValue('--mouse-x')).toBeTruthy();
    }

    expect(screen.getByText(/Точне виявлення пауз із мітками часу/i)).toBeInTheDocument();
    expect(screen.getByText(/Аналіз слів-паразитів і темпу/i)).toBeInTheDocument();
    expect(screen.getByText(/PRO-досягнення та майстерність темпу/i)).toBeInTheDocument();

    const startCta = screen.getByRole('link', { name: /Почати репетицію/i });
    expect(startCta).toHaveAttribute('href', '/auth?mode=register');

    const loginLinks = screen.getAllByRole('link', { name: /Увійти/i });
    expect(loginLinks).toHaveLength(1);
    expect(loginLinks[0]).toHaveAttribute('href', '/auth?mode=login');
  });

  it('links authenticated users to /practice and /dashboard', () => {
    authState.user = { id: 1, email: 'speaker@stagepulse.dev', is_pro: false };
    renderLanding();

    expect(screen.getByRole('link', { name: /Почати репетицію/i })).toHaveAttribute(
      'href',
      '/practice'
    );
    expect(screen.getByRole('link', { name: /Відкрити статистику/i })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });

  it('switches copy to English via UA | EN pill', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByRole('link', { name: /Start Practicing/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Log In/i })).toHaveLength(1);
  });
});
