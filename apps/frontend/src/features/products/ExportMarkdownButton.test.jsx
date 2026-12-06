import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExportMarkdownButton from './ExportMarkdownButton.jsx';
import { analysisToMarkdown } from './reviewMarkdown.js';

vi.mock('./reviewMarkdown.js', () => ({
  analysisToMarkdown: vi.fn(() => '# Mocked Markdown'),
}));

describe('ExportMarkdownButton', () => {
  const product = {
    productId: 'p-42',
    productName: '  Smart Coffee Maker  ',
    amazonUrl: 'https://www.amazon.com/dp/B099999999',
  };
  const reviews = [{ reviewId: '1', rating: 5, text: 'Brews fast' }];
  const history = [{ question: 'Is the carafe glass?', answer: 'Yes.' }];

  let createObjectURLSpy;
  let revokeObjectURLSpy;
  let clickSpy;
  let appendChildSpy;
  let removeChildSpy;

  beforeEach(() => {
    createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/md-id');
    revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    appendChildSpy = vi.spyOn(document.body, 'appendChild');
    removeChildSpy = vi.spyOn(document.body, 'removeChild');
  });

  afterEach(() => {
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    clickSpy.mockRestore();
    appendChildSpy.mockRestore();
    removeChildSpy.mockRestore();
    vi.clearAllMocks();
  });

  it('renders heading, helper description, and download button', () => {
    render(<ExportMarkdownButton product={product} reviews={reviews} history={history} />);

    expect(
      screen.getByRole('heading', { name: 'Generate Analysis Summary' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Generates a human-readable markdown summary of the current analysis.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download Markdown Summary' }),
    ).toBeInTheDocument();
  });

  it('generates markdown, creates a slugified download link, clicks it, and revokes the object URL', async () => {
    const user = userEvent.setup();
    render(<ExportMarkdownButton product={product} reviews={reviews} history={history} />);

    await user.click(screen.getByRole('button', { name: 'Download Markdown Summary' }));

    expect(analysisToMarkdown).toHaveBeenCalledWith(product, reviews, history);
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);

    const blobArg = createObjectURLSpy.mock.calls[0][0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe('text/markdown;charset=utf-8;');
    await expect(blobArg.text()).resolves.toBe('# Mocked Markdown');

    const anchor = appendChildSpy.mock.calls.find(
      ([node]) => node instanceof HTMLAnchorElement,
    )?.[0];
    expect(anchor).toBeDefined();
    expect(anchor.getAttribute('href')).toBe('blob:http://localhost/md-id');
    expect(anchor.getAttribute('download')).toBe('smart-coffee-maker-analysis.md');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(removeChildSpy).toHaveBeenCalledWith(anchor);
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://localhost/md-id');
  });

  it('uses "export-analysis.md" when productName is omitted', async () => {
    const user = userEvent.setup();
    render(
      <ExportMarkdownButton
        product={{ productId: 'p-1', amazonUrl: 'https://example.com' }}
        reviews={[]}
        history={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Download Markdown Summary' }));

    const anchor = appendChildSpy.mock.calls.find(
      ([node]) => node instanceof HTMLAnchorElement,
    )?.[0];
    expect(anchor?.getAttribute('download')).toBe('export-analysis.md');
  });
});