import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/App';
import { MemoryEntryStore } from '../../src/storage/memoryStore';
import { SIN_PRIVACY_WARNING } from '../../src/domain/validation';

describe('US1 - Daily EI Job Search Activity Management', () => {
  it('allows immediate zero-account logging, non-application entry, editing, filtering, and confirmed deletion', async () => {
    const user = userEvent.setup();
    const store = new MemoryEntryStore();

    render(<App storeOverride={store} />);

    // Immediately accessible without login wall
    expect(await screen.findByRole('heading', { name: /Log Job Search Activity/i })).toBeInTheDocument();

    // Create a Job Application entry
    await user.type(screen.getByLabelText(/Employer \/ Organization/i), 'Northwind Traders');
    await user.type(screen.getByLabelText(/Position Sought/i), 'Logistics Coordinator');
    await user.type(screen.getByLabelText(/Job Posting Link/i), 'https://example.com/jobs/42');
    await user.type(screen.getByLabelText(/Notes/i), 'Submitted tailored resume');
    await user.click(screen.getByRole('button', { name: /Save Activity/i }));

    expect(await screen.findByText(/Northwind Traders — Logistics Coordinator/i)).toBeInTheDocument();

    // Create a non-application qualifying activity without an employer name
    await user.selectOptions(
      screen.getByLabelText(/Service Canada Activity Category/i),
      'resume_cover_letter',
    );
    await user.type(screen.getByLabelText(/Notes/i), 'Updated skills section');
    await user.click(screen.getByRole('button', { name: /Save Activity/i }));

    expect(await screen.findByText(/Self-Directed EI Effort/i)).toBeInTheDocument();
    expect(screen.getByText(/Job Search Log \(2\)/i)).toBeInTheDocument();

    // Filter by keyword
    await user.type(screen.getByLabelText(/Search entries/i), 'Northwind');
    expect(screen.getByText(/Job Search Log \(1 of 2\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear filters/i }));

    // Edit an entry
    const editButtons = screen.getAllByRole('button', { name: /^Edit$/i });
    await user.click(editButtons[0]);
    const notesInput = screen.getByLabelText(/Notes/i);
    await user.clear(notesInput);
    await user.type(notesInput, 'Edited note persisted');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText(/Edited note persisted/i)).toBeInTheDocument();

    // Delete with explicit confirmation
    const deleteButtons = screen.getAllByRole('button', { name: /^Delete$/i });
    await user.click(deleteButtons[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Delete Entry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Job Search Log \(1\)/i)).toBeInTheDocument();
    });
  });

  it('blocks SIN input and preserves user form fields on validation errors', async () => {
    const user = userEvent.setup();
    const store = new MemoryEntryStore();

    render(<App storeOverride={store} />);
    await screen.findByRole('heading', { name: /Log Job Search Activity/i });

    const orgInput = screen.getByLabelText(/Employer \/ Organization/i);
    const notesInput = screen.getByLabelText(/Notes/i);

    await user.type(orgInput, 'Maple Corp');
    await user.type(notesInput, 'My SIN is 123-456-789');

    expect(screen.getByText(SIN_PRIVACY_WARNING)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save Activity/i }));

    // Form input is preserved so nothing is lost
    expect(orgInput).toHaveValue('Maple Corp');
    expect(notesInput).toHaveValue('My SIN is 123-456-789');
    expect(await store.listEntries()).toHaveLength(0);
  });
});
