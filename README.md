# Namelume Site Monitor

[![Latest version](https://img.shields.io/github/v/release/Namelume/namelume-site-monitor?label=version&color=007575)](https://github.com/Namelume/namelume-site-monitor/releases/latest)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-007575)](LICENSE)
![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0F1B33)

A domain expiry checker and website uptime monitor for Windows, in one small app. It watches many websites at once. It warns you before a domain expires, before an SSL certificate expires, when DNS stops pointing to a server, or when a site goes down.

It is made for freelancers, web designers and small agencies who look after client websites. It is free and open source, and it needs no account.

![The main window, with made-up websites](screenshots/1-main-window.png)

## Install it

You need Windows 10 or 11 (64-bit).

1. Open the [download page](https://github.com/Namelume/namelume-site-monitor/releases/latest).
2. Download the file that starts with `Namelume-Site-Monitor-Setup`.
3. Open it and follow the steps. Keep **Only for me** selected. You can choose the folder.

If you do not want to install anything, download `Namelume-Site-Monitor-Portable` instead. Unzip the whole folder, then open `Namelume Site Monitor.exe` inside it.

### Windows says "unknown publisher"

Windows may show a blue box with the words "Windows protected your PC". This happens because the app does not have a paid signing certificate yet. It does not mean that Windows found a virus.

1. Make sure you downloaded the file from this project's [Releases page](https://github.com/Namelume/namelume-site-monitor/releases), and nowhere else.
2. Click the small words **More info**. At first you see only a "Don't run" button.
3. Now a **Run anyway** button appears. Click it.

If you are not sure where the file came from, do not run it. If Windows blocks the app and offers no "Run anyway", please leave that protection on.

<details>
<summary>Check that your download is the original file (optional)</summary>

Each release has a file called `SHA256SUMS.txt`. It holds a long code for each download. Open PowerShell in your download folder and type this, with the name of your file:

```
Get-FileHash .\Namelume-Site-Monitor-Setup-1.0.0.exe
```

The code it shows must be the same as the one in `SHA256SUMS.txt`. Capital letters do not matter.

</details>

## Use it

1. Click **Add website** and type a domain, for example `example.com`.
2. Wait a few seconds for the first check.
3. Click a website to see the reason for each result.

| Colour | Meaning |
|---|---|
| Red | The domain or certificate ends in 7 days or less, the domain registration has lapsed, the site is down, the domain has no address, or the certificate does not match |
| Yellow | The domain or certificate ends in 30 days or less, or the certificate's issuer could not be confirmed |
| Green | All fine |
| Grey | Could not check. The app says why and never guesses |

![The details of one website](screenshots/2-details.png)

**Daily check:** while the app is open, it checks each website once a day. When a website turns red, Windows shows a notification. The app cannot check or warn you while it is closed.

**Import:** add many websites at once from a CSV file, which Excel can save. The file needs a column named `domain`. The columns `label` (client name) and `note` are optional. See [the sample file](samples/sample-20-domains.csv), which has 3 bad lines on purpose.

**Export:** save your list with the latest results as a CSV file.

## Which domain endings work

We tested domain expiry dates with .com, .net, .org, .in, .co.in, .io, .co, .xyz, .online, .store, .shop and .app. Many other endings work too. Some registries do not publish the date, and then the app shows grey for it. The SSL, DNS and up/down checks do not depend on the ending.

## What the words mean

- **Domain expiry:** the date a domain registration ends. If it is not renewed, the website and email stop working.
- **SSL certificate:** the digital certificate that makes a website open with https and a padlock. It has an end date.
- **DNS:** the internet's address book. It connects a domain name to the server where the website lives.
- **Up / down:** whether the website opens at all right now.

## Limits

- The app checks once a day, and only while it is open. If you need checks every few minutes, use an online service.
- Some registries do not publish expiry dates. The app shows grey for those domains.
- Some websites block automatic checks. The app shows grey for those too.
- Some registries add a year on the expiry day, before anyone has paid. Always confirm a renewal with your domain provider.

## Privacy

No tracking, no analytics and no accounts. Your list stays on your computer. See [PRIVACY.md](PRIVACY.md).

## Found a problem?

Please [open an issue](https://github.com/Namelume/namelume-site-monitor/issues). Say what you did, what you expected and what happened. Issues are public, so leave out your clients' names and websites.

For a security problem, please follow [SECURITY.md](SECURITY.md) instead.

## Uninstall it

Open Windows Settings, then **Apps**, find Namelume Site Monitor and choose **Uninstall**. Your list is kept, in case you install the app again. To remove the list too, type `%APPDATA%` in the File Explorer address bar and delete the folder `Namelume Site Monitor`.

## Planned, not in version 1

Mac and Linux versions, email alerts, team sharing, cloud accounts, automatic updates, a paid code-signing certificate and a browser extension.

## For programmers

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm ci
npm run dev                     # start the app
npm run verify                  # all code checks and tests
npm run check -- example.com    # check one website without the window
npm run package                 # build the installer, on Windows
```

On Windows you can double-click `Start-App.cmd` and `Build-Installer.cmd` instead. See [CONTRIBUTING.md](CONTRIBUTING.md).

## How it was made

Namelume had the idea, made the product decisions and tested the app on real websites. The code was written with an AI assistant.

## Licence

Free and open source under the [MIT licence](LICENSE).

Made by [Namelume](https://namelume.in).
