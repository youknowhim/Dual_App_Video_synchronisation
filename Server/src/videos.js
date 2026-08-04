/**
 * Predefined video catalog. Read-only reference data, so an array is enough —
 * there is nothing here a database would protect.
 *
 * Every URL was checked for three things: it responds, it supports HTTP range
 * requests (without which seeking cannot work), and it streams comfortably
 * faster than real time. `durationMs` was read from each file's MP4 metadata
 * rather than estimated, because the server clamps seeks against it.
 *
 * To use your own videos, drop .mp4 files into `Server/public/videos/` and give
 * them a `url` of `/videos/yourfile.mp4` — they are served straight from here.
 */
export const videos = [
  {
    id: 'bunny-clip',
    title: 'Big Buck Bunny (clip)',
    description: '10 second clip — quickest way to see two displays start together.',
    durationMs: 10027,
    url: 'https://www.w3schools.com/html/mov_bbb.mp4',
  },
  {
    id: 'oceans',
    title: 'Oceans',
    description: '46 seconds of slow motion — makes small drift easy to see.',
    durationMs: 46613,
    url: 'https://vjs.zencdn.net/v/oceans.mp4',
  },
  {
    id: 'sintel-trailer',
    title: 'Sintel (trailer)',
    description: 'Blender Foundation open movie trailer, fast cuts.',
    durationMs: 52209,
    url: 'https://media.w3.org/2010/05/sintel/trailer.mp4',
  },
  {
    id: 'reference-clip',
    title: 'Reference Clip (5 min)',
    description: 'Long enough to test seeking to arbitrary timestamps.',
    durationMs: 300140,
    url: 'https://media.w3.org/2010/05/video/movie_300.mp4',
  },
  {
    id: 'bunny-full',
    title: 'Big Buck Bunny (full)',
    description: 'The full 10 minute short — for testing long sessions.',
    durationMs: 596480,
    url: 'https://media.w3.org/2010/05/bunny/movie.mp4',
  },
];

export function findVideo(id) {
  return videos.find((video) => video.id === id);
}
