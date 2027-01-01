import { useState } from 'react';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import type { GenreCatalogEntry } from '@/lib/genres';

const GENRE_CARD_GRADIENTS = [
  'linear-gradient(135deg, #2b443e 0%, #1e312d 100%)',
  'linear-gradient(135deg, #1b8c85 0%, #126a64 100%)',
  'linear-gradient(135deg, #c1860e 0%, #986706 100%)',
  'linear-gradient(135deg, #0d335c 0%, #082341 100%)',
  'linear-gradient(135deg, #a88971 0%, #846a56 100%)',
  'linear-gradient(135deg, #748b80 0%, #596c63 100%)',
  'linear-gradient(135deg, #d13ea0 0%, #a3287b 100%)',
  'linear-gradient(135deg, #da4a43 0%, #af342e 100%)',
  'linear-gradient(135deg, #263138 0%, #1a2228 100%)',
  'linear-gradient(135deg, #4f254a 0%, #371734 100%)',
];

const PAGE_SIZE = 10;

export function GenreShowcaseGrid({
  genres,
  onSelectGenre,
  activeGenreId,
  showCounts = false,
  onDeleteGenre,
}: {
  genres: GenreCatalogEntry[];
  onSelectGenre: (genre: GenreCatalogEntry) => void;
  activeGenreId?: string;
  showCounts?: boolean;
  onDeleteGenre?: (genre: GenreCatalogEntry) => void;
}) {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(genres.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * PAGE_SIZE;
  const visibleGenres = totalPages > 1 ? genres.slice(start, start + PAGE_SIZE) : genres;

  if (!genres.length) return null;

  return (
    <div className={`gs-genre-showcase ${totalPages > 1 ? 'has-nav' : ''}`.trim()}>
      {totalPages > 1 ? (
        <button
          type="button"
          className="gs-genre-nav prev"
          aria-label="Xem các thể loại trước"
          disabled={safePage === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <Icon name="chevron" />
        </button>
      ) : null}

      <div className="gs-genre-grid">
        {visibleGenres.map((g, i) => {
          const paletteIndex = start + i;
          const isActive = Boolean(activeGenreId && activeGenreId === g.id);
          return (
            <div key={g.id} className="gs-genre-item">
              <button
                type="button"
                className={`gs-genre-card ${isActive ? 'active' : ''}`.trim()}
                style={{ backgroundImage: GENRE_CARD_GRADIENTS[paletteIndex % GENRE_CARD_GRADIENTS.length] }}
                onClick={() => onSelectGenre(g)}
              >
                <span className="gs-genre-title">{g.name}</span>
                {showCounts ? <span className="gs-genre-meta">{g.tracks.length} bài hát</span> : null}
                <span className="gs-genre-orb" aria-hidden="true">
                  <Artwork item={g.coverArtwork} />
                </span>
              </button>
              {onDeleteGenre ? (
                <button
                  type="button"
                  className="gs-genre-del"
                  title={`Xóa thể loại ${g.name}`}
                  aria-label={`Xóa thể loại ${g.name}`}
                  onClick={() => onDeleteGenre(g)}
                >
                  <Icon name="close" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {totalPages > 1 ? (
        <button
          type="button"
          className="gs-genre-nav next"
          aria-label="Xem thêm thể loại"
          disabled={safePage >= totalPages - 1}
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        >
          <Icon name="chevron" />
        </button>
      ) : null}
    </div>
  );
}
