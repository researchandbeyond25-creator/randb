// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SectionHeading from '@/components/site/SectionHeading';

describe('SectionHeading', () => {
  it('renders an accessible heading and optional lead', () => {
    render(<SectionHeading id="services-title" title="Services" lead="Choose a service" />);
    expect(screen.getByRole('heading', { name: 'Services', level: 2 })).toHaveAttribute('id', 'services-title');
    expect(screen.getByText('Choose a service')).toBeVisible();
  });
  it('omits an absent lead', () => {
    const { container } = render(<SectionHeading title="সেবা" />);
    expect(screen.getByRole('heading', { name: 'সেবা' })).toBeVisible();
    expect(container.querySelector('p')).toBeNull();
  });
});
