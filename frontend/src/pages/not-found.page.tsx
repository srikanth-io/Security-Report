import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { Home } from '../components/icons';
import { EmptyState, Page } from '../components/page';
import { Button } from '../components/ui/button';

const t = ui.common.notFound;

/** Any address that matches no screen. */
export function NotFoundPage() {
  return (
    <Page crumbs={[ui.common.crumbs.home, t.crumb]}>
      <EmptyState
        art="notFound"
        title={t.title}
        body={t.body}
        actions={
          <Button size="icon" aria-label={t.action} asChild>
            <Link to="/" className="no-underline">
              <Home aria-hidden="true" />
            </Link>
          </Button>
        }
      />
    </Page>
  );
}
