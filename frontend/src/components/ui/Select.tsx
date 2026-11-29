import { forwardRef, type SelectHTMLAttributes } from 'react';

/**
 * Every choice from a list of values (Plan CZ, 29/11/2026): the browser's own `<select>`, so the keyboard, screen readers,
 * forms and `onChange` work as they always did, with its list drawn in the club's look where the browser lets a page draw
 * it (`appearance: base-select`, modern-web-guidance "branded-select-styling"; Chrome and Edge from 135, Safari from 27).
 * Windows drew that list as a square system box that ignored the page's colours and dark mode. Only with a mouse or a pen
 * (`pointer: fine`): a phone keeps its own picker (the wheel on an iPhone), and Firefox its list, as before.
 *
 * The look of the closed field stays with its caller (`ui.field`, a filter's width), as for any field; `hb-select` in
 * `index.css` draws the open list.
 */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className = '', children, ...rest }, ref) {
  return (
    <select ref={ref} {...rest} className={`hb-select ${className}`}>
      {children}
    </select>
  );
});
