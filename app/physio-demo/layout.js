import './physio-demo.css';

export const metadata = {
  title: 'Seeds Physio — live movement coaching',
  description: 'Camera-based physiotherapy coaching demo with live movement accuracy scoring.',
};

export default function PhysioDemoLayout({ children }) {
  return <div className="pd">{children}</div>;
}
