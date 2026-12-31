import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import TokenPage from './page';
import StablecoinPage from '../stablecoin/page';

afterEach(cleanup);

it.each([TokenPage, StablecoinPage])('explains the testnet phase and offers working routes on %s', Page => {
  render(<Page />);
  expect(screen.getByText('Testnet Phase')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Verify a vote' }).getAttribute('href')).toBe('/verify');
  expect(screen.getByRole('link', { name: 'How it works' }).getAttribute('href')).toBe('/how-it-works');
  expect(screen.queryByRole('button')).toBeNull();
});
