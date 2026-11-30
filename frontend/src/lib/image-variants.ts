// Lives in @hbac/article now (the Worker renders an article's HTML with the same code); kept here for the screens importing it.
// The subpath, not the package: the package's main holds the Markdown renderer, which the entry bundle must not pull in.
export { resized, srcSetFor, dropVariants, srcSetUpTo, CARD_COVER_SIZES, CARD_COVER_WIDTHS } from '@hbac/article/image-variants';
