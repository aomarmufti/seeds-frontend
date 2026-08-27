import './physio-demo.css';

export const metadata = {
  title: 'Seeds Physio — live movement coaching',
  description: 'Camera-based physiotherapy coaching demo with live movement accuracy scoring.',
};

// Overrides the site's dark theme colour so mobile browser chrome matches the
// demo's cream background instead of framing it in navy.
export const viewport = {
  themeColor: '#FBF8F3',
};

export default function PhysioDemoLayout({ children }) {
  return <div className="pd">{children}</div>;
}
