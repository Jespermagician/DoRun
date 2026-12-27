import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the login page at the root route', () => {
  render(<App />);

  expect(
    screen.getByRole('heading', { name: /anmelden/i })
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/e-mail-adresse/i)).toBeInTheDocument();
});
