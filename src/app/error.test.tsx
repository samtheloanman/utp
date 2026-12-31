import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AppErrorBoundary from './error';

describe('Root route error boundary (src/app/error.tsx)', () => {
  it('renders a civic recovery UI and calls reset when clicked', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    try {
      render(<AppErrorBoundary error={new Error('Test client exception')} reset={reset} />);
      expect(screen.getByRole('heading', { name: /something interrupted this view/i })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(reset).toHaveBeenCalledTimes(1);
    } finally {
      errSpy.mockRestore();
    }
  });
});
