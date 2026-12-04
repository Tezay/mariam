import { NotFoundIllustration } from '@/components/illustrations';
import { ErrorPage } from './ErrorPage';

export function NotFound() {
  return (
    <ErrorPage
      illustration={<NotFoundIllustration className="w-44" />}
      title="Page introuvable"
      text="L'adresse est peut-être incomplète, ou la page a été déplacée."
      code={404}
    />
  );
}
