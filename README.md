# Workshop Manager · Angular client

Run the monolith with Docker Compose on port 8080. With Node 26 and npm installed, run `npm ci` and `npm start`. Open http://localhost:4200 and choose a demo role to fill the login form.

The development proxy forwards /api to the backend. Set API_TARGET before starting Angular to select another compatible service. The access token stays in memory and is cleared on refresh, sign-out or an unauthorized response.

Admins can add, edit and delete customers and vehicles, and transfer vehicles between owners. Both roles can search vehicles by plate, brand or model and filter by owner. Vehicles with work orders cannot be deleted. Both roles can search and sort the customer directory, filter work orders by status and browse inventory. Customers with linked vehicles cannot be deleted.

Run `npm test -- --watch=false` for component and authentication tests and `npm run build` for an optimized bundle.

## Preview

![Workshop overview](docs/dashboard.png)

[Sign in](docs/login.png) · [Mobile dashboard](docs/mobile.png)

[Customer directory](docs/customers.png) · [Mobile directory](docs/customers-mobile.png)

[Vehicle directory](docs/vehicles.png) · [Mobile vehicles](docs/vehicles-mobile.png)

## Inventory

Admins can maintain parts and receive stock. Mechanics have read-only access. The low-stock filter includes items whose available quantity (on hand minus reserved) is at or below the minimum. Editing a price leaves inventory quantities unchanged.

[Inventory](docs/inventory.png) · [Mobile inventory after restocking](docs/inventory-mobile.png)

## Work orders

Both roles can open a recent order from the dashboard or filter the repair history by vehicle and status. Create a repair, set labor costs, reserve parts and start work. Completing a repair consumes the reserved units and adds the order total to revenue. Cancelling releases the reservation. Closed orders are read-only.

[Repair details](docs/orders.png) · [Mobile repair details](docs/orders-mobile.png)
