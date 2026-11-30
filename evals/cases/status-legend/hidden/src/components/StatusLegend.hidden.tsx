import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusLegend } from './StatusLegend';

describe('StatusLegend (eval)', () => {
  it('shows every label', () => {
    const items = [
      { status: 'loaded', label: 'Loaded', color: '#2a2' },
      { status: 'error', label: 'Failed', color: '#a22' },
    ];

    render(<StatusLegend items={items} />);

    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });
});
