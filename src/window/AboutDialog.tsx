import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.tsx';
import { StatusMark } from './SiteTable.tsx';

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const [version, setVersion] = useState('');
  useEffect(() => void window.siteMonitor.getVersion().then(setVersion), []);

  return (
    <Dialog title="About Namelume Site Monitor" onClose={onClose}>
      <p>
        Version {version}. Free and open source (MIT licence).
        <br />
        Made by{' '}
        <button className="link" onClick={() => void window.siteMonitor.openNamelume()}>
          Namelume
        </button>
      </p>

      <h3>What the colours mean</h3>
      <dl className="help">
        <dt>
          <StatusMark status="red" />
        </dt>
        <dd>
          The domain or SSL certificate ends in 7 days or less, the domain has lapsed, the site is
          down, it has no address, or the certificate does not match.
        </dd>
        <dt>
          <StatusMark status="yellow" />
        </dt>
        <dd>
          The domain or SSL certificate ends in 30 days or less, or the certificate’s issuer could
          not be confirmed.
        </dd>
        <dt>
          <StatusMark status="grey" />
        </dt>
        <dd>The app could not check. Click the website to see why.</dd>
        <dt>
          <StatusMark status="green" />
        </dt>
        <dd>All four checks are fine.</dd>
      </dl>

      <h3>What the words mean</h3>
      <dl className="help">
        <dt>Domain expiry</dt>
        <dd>
          The date a domain registration ends. If it is not renewed, the website and email stop
          working.
        </dd>
        <dt>SSL certificate</dt>
        <dd>
          The digital certificate that makes a website open with https and a padlock. It has an end
          date.
        </dd>
        <dt>DNS</dt>
        <dd>
          The internet’s address book. It connects a domain name to the server where the website
          lives.
        </dd>
        <dt>Up / down</dt>
        <dd>Whether the website opens at all right now.</dd>
        <dt>RDAP</dt>
        <dd>The public, standard way to look up domain registration details, like the end date.</dd>
      </dl>

      <h3>Checks and notifications</h3>
      <p>
        While the app is open, it checks each website once a day. When a website turns red, Windows
        shows a notification, at most once a day for each website.
      </p>

      <h3>Import and export</h3>
      <p>
        Import reads a CSV file, which Excel can save. It needs a column with the name <b>domain</b>
        . The columns <b>label</b> (client name) and <b>note</b> are optional. Export saves your
        list with the latest results.
      </p>

      <h3>Privacy</h3>
      <p>
        Your site list stays on your computer. The app only contacts the public domain registries
        (RDAP) and the websites you add, to run the checks.
      </p>
      <div className="actions end">
        <button autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
