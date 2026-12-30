/* Stand-in for next/link, used only by the local preview build. */
import { navigate } from './navigation';
export default function Link({ href, onClick, children, ...rest }: any) {
  return (
    <a href={href} {...rest} onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || String(href).startsWith('http') || String(href).startsWith('mailto')) return;
      e.preventDefault(); navigate(String(href));
    }}>{children}</a>
  );
}
