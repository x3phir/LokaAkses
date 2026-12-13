import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button } from './components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Input } from './components/ui/input';
import { Textarea } from './components/ui/textarea';
import { Label } from './components/ui/label';
import { Alert } from './components/ui/alert';
import { Separator } from './components/ui/separator';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './components/ui/table';

// Render the upstream React components at build time. The single-file prototype
// reuses this exact markup; it does not download or transpile React in the browser.
export function templates() {
  const render = (node: React.ReactNode) => renderToStaticMarkup(node);
  const result: Record<string, string> = {
    card: render(<Card />),
    cardHeader: render(<CardHeader />),
    cardTitle: render(<CardTitle role="heading" aria-level={2} />),
    cardContent: render(<CardContent />),
    input: render(<Input />),
    textarea: render(<Textarea />),
    label: render(<Label />),
    alert: render(<Alert />),
    separator: render(<Separator />),
    table: render(<Table />),
    tableHeader: render(<table><TableHeader /></table>),
    tableBody: render(<table><TableBody /></table>),
    tableRow: render(<table><tbody><TableRow /></tbody></table>),
    tableHead: render(<table><thead><tr><TableHead /></tr></thead></table>),
    tableCell: render(<table><tbody><tr><TableCell /></tr></tbody></table>),
  };
  for (const variant of ['default', 'outline', 'secondary', 'ghost', 'destructive'] as const) {
    result['button-' + variant] = render(<Button variant={variant} />);
    result['link-' + variant] = render(<Button variant={variant} asChild><a /></Button>);
    result['badge-' + variant] = render(<Badge variant={variant} />);
  }
  return result;
}
