# Privacy

Namelume Site Monitor collects no data about you. It has no telemetry, no analytics and no crash reporting. Nothing is sent to Namelume.

To run the checks, it contacts only:

- **The websites you add**, to see whether they open and to read their SSL certificate. If a website sends visitors to another address, the app follows it.
- **The public domain registries**, to ask when a domain ends. They see the domain name and your internet address, as with any lookup.
- **IANA** (data.iana.org), the organisation that publishes the official list of registries. The list is downloaded at most once every 7 days and kept on your computer.
- **Your normal DNS service**, usually your internet provider, to look up addresses. If a site does not open, the app also looks up `data.iana.org` to see whether your computer is offline.

Websites and registries can see that a check came from Namelume Site Monitor, because the app names itself.
