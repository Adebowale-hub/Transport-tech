# UniTransit

A responsive, dependency-free landing page for the campus transport waitlist.

## Run locally

From this directory, run:

```sh
python -m http.server 8000
```

Open http://localhost:8000. The page also works when opened directly as a file.

## Connect submissions

Set `waitlistEndpoint` in `config.js` to the URL of your existing waitlist service. The browser sends a JSON POST containing `{"email":"student@university.edu"}`. A 2xx response displays the success state. Other responses and network failures display a retry message. For a different origin, the service must allow requests from the website's origin.

With the URL empty, the form validates input and displays a preview notice. No email is stored or submitted. No backend is included. Configure the service to handle storage and any confirmation emails before launch.

## Checks

```sh
node --check app.js
node --check config.js
node --test
```

The illustration is an original SVG and respects reduced-motion preferences. The layout uses system fonts and requires no external assets.
