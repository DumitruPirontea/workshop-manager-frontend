# Workshop Manager · Angular client

Run the monolith with Docker Compose on port 8080. With Node 26 and npm installed, run `npm ci` and `npm start`. Open http://localhost:4200 and choose a demo role to fill the login form.

The development proxy forwards /api to the backend. Set API_TARGET before starting Angular to select another compatible service. The access token stays in memory and is cleared on refresh, sign-out or an unauthorized response.

The first version includes authentication, a dashboard, order status filters and inventory search. List views are read-only.

Run `npm test -- --watch=false` for component and authentication tests and `npm run build` for an optimized bundle.

## Preview

![Workshop overview](docs/dashboard.png)

[Sign in](docs/login.png) · [Mobile dashboard](docs/mobile.png)
