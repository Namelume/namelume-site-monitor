# Changelog

## 1.0.0 (first public release)

- New name: Namelume Site Monitor (before: Client Site Watch).
- Windows installer and portable copy.
- App icon.
- README for people who are not programmers.

## 0.3.0 (29 December 2026)

- Import websites from a CSV file, with a list of skipped lines and reasons.
- Export the list with the latest results to a CSV file.
- Each website is checked once a day while the app is open.
- Windows notification when a website turns red.

## 0.2.0 (29 December 2026)

- The app window: table, sorting, filters, search, details and help.
- Add, edit and delete websites. The list is saved on this computer.
- A website that blocks the check is now grey, not red.
- A first check that was cut short starts again when the app opens.

## 0.1.0 (29 December 2026)

- First version of the checking engine: domain expiry, SSL certificate, DNS and up/down.
- Command-line runner that prints results in plain words.
- Failed connections are tried once more, and a failed address lookup no longer makes a site look down.
- If the direct address lookup gets no answer, the app asks Windows.
