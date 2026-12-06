// "Alla konserter" in the top bar of concert and venue pages.
//
// It always leads to the listing (with the filters the visitor last used).
// Only when the page just before this one *was* the listing do we use
// history.back() instead — that restores the listing's scroll position too.
// Coming from another concert or a venue page, a plain history.back() would
// land there, not on "all concerts".

const CURRENT = 'jk:current';
const PREVIOUS = 'jk:previous';
let tracking = false;

/** Remember the previous page's URL across view-transition navigations. */
export function trackPages() {
  if (tracking) return;
  tracking = true;
  document.addEventListener('astro:page-load', () => {
    try {
      const here = location.pathname;
      const before = sessionStorage.getItem(CURRENT);
      if (before !== here) {
        sessionStorage.setItem(PREVIOUS, before ?? '');
        sessionStorage.setItem(CURRENT, here);
      }
    } catch (e) {}
  });
}

/** Wire up the [data-back] link on the current page. */
export function initBackLink() {
  const back = document.querySelector<HTMLAnchorElement>('[data-back]');
  if (!back) return;
  let last: string | null = null;
  let previous: string | null = null;
  try {
    last = sessionStorage.getItem('jk:lastListing');
    previous = sessionStorage.getItem(PREVIOUS);
  } catch (e) {}
  // The href is the real target (also for open-in-new-tab and direct visits).
  back.setAttribute('href', last || '/');
  if (back.dataset.bound) return;
  back.dataset.bound = '1';
  back.addEventListener('click', (e) => {
    let prev = previous;
    try {
      prev = sessionStorage.getItem(PREVIOUS);
    } catch (err) {}
    if ((prev === '/' || prev === '/favoriter') && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  });
}
