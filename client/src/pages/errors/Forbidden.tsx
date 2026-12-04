import { ForbiddenIllustration } from '@/components/illustrations';
import { ErrorPage } from './ErrorPage';

export function Forbidden() {
  return (
    <ErrorPage
      illustration={<ForbiddenIllustration className="w-44" />}
      title="Accès réservé"
      text="Cette page est réservée aux administrateurs du restaurant."
      code={403}
    />
  );
}
