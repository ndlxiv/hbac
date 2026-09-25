import { About } from './sections/About';
import { Activities } from './sections/Activities';
import { Hero } from './sections/Hero';
import { LatestNews } from './sections/LatestNews';
import { Recruitment } from './sections/Recruitment';

/**
 * The club landing page: one page, navigated by anchors.
 *
 * Multi-page was the first plan, but the closest comparable site
 * (banvannghethethao) uses a single page with anchor navigation, and at club
 * scale that is the right amount of structure — a visitor scrolls once rather
 * than hunting through a seven-item menu.
 */
export function LandingPage() {
  return (
    <>
      <Hero />
      <About />
      <Activities />
      <LatestNews />
      <Recruitment />
    </>
  );
}
