import { useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export function NotFoundView() {
  useDocumentTitle('Page not found');
  const navigate = useNavigate();

  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xl text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container-high text-primary">
        <Icon name="gpp_bad" className="text-headline-lg" />
      </span>
      <p className="font-mono text-mono-sm text-outline tabular-nums">404</p>
      <h1 className="font-headline text-headline-lg text-on-surface">
        This route is not in the realm
      </h1>
      <p className="max-w-md font-body text-body-md text-on-surface-variant">
        The page you requested does not exist. Return to the security overview to
        continue auditing contracts.
      </p>
      <Button
        leadingIcon="arrow_forward"
        onClick={() => navigate('/overview')}
      >
        Back to overview
      </Button>
    </section>
  );
}
