/** Which game this page is: the one with a server, or the offline one (docs/offline.md). */
if (import.meta.env.VITE_OFFLINE || new URLSearchParams(location.search).get('offline') === '1') {
  void import('./offline/main');
} else {
  void import('./main');
}
