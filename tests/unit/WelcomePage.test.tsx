import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WelcomePage } from '../../src/components/WelcomePage';

describe('WelcomePage', () => {
  it('renders civic welcome content, independence notice, source code link, and auth actions', async () => {
    const user = userEvent.setup();
    const onOpenAuth = vi.fn();
    const onOpenGuide = vi.fn();

    render(<WelcomePage onOpenAuth={onOpenAuth} onOpenGuide={onOpenGuide} />);

    expect(
      screen.getByRole('heading', { name: /keep an audit-ready record of your job search/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/not affiliated with service canada/i)).toBeInTheDocument();

    const sourceLink = screen.getByRole('link', { name: /view source code/i });
    expect(sourceLink).toHaveAttribute('href', 'https://github.com/adilkamalmir/loghunt');
    expect(sourceLink).toHaveAttribute('target', '_blank');
    expect(sourceLink).toHaveAttribute('rel', expect.stringContaining('noopener'));

    await user.click(screen.getByRole('button', { name: /sign in \/ create account/i }));
    expect(onOpenAuth).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /read ei job search guide/i }));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
  });
});
