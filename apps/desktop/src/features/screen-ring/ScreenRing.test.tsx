import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ScreenRing } from './ScreenRing';
import { readScreenRing, type ScreenRingData } from './screenRingData';

const data: ScreenRingData = {
  note: 'Clique ici pour enregistrer',
  noteAbove: false,
  ring: { x: 112, y: 0, width: 116, height: 46 },
};

afterEach(() => {
  delete window.__CATDESK_RING__;
});

describe('ScreenRing', () => {
  it('place l’anneau où Rust l’a calculé, avec la phrase signée CatDesk', () => {
    render(<ScreenRing data={data} />);
    expect(screen.getByTestId('ring')).toHaveStyle({
      left: '112px',
      top: '0px',
      width: '116px',
      height: '46px',
    });
    expect(screen.getByText(/Clique ici pour enregistrer/)).toHaveTextContent('CatDesk :');
  });

  it('sans phrase, dit quand même pourquoi il est là', () => {
    render(<ScreenRing data={{ ...data, note: '' }} />);
    expect(screen.getByText(/c’est ici/)).toBeInTheDocument();
  });

  it('affiche la phrase du modèle comme du texte, pas comme du HTML', () => {
    const { container } = render(<ScreenRing data={{ ...data, note: '<b>gras</b>' }} />);
    expect(container.querySelector('b')).toBeNull();
    expect(screen.getByText(/<b>gras<\/b>/)).toBeInTheDocument();
  });

  it('sans donnée, n’affiche rien', () => {
    expect(readScreenRing()).toBeNull();
    const { container } = render(<ScreenRing data={readScreenRing()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lit la donnée posée par Rust', () => {
    window.__CATDESK_RING__ = data;
    expect(readScreenRing()).toEqual(data);
  });
});
