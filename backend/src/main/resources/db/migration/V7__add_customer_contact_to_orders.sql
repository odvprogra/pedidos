alter table accounts add column phone varchar(16);

alter table orders
    add column customer_name varchar(100),
    add column customer_phone varchar(16),
    add column restaurant_address varchar(200),
    add column note varchar(200),
    add column rejection_reason varchar(20)
        check (rejection_reason in ('OUT_OF_STOCK', 'CLOSING', 'TOO_BUSY')),
    add constraint orders_rejection_reason_status_check
        check (rejection_reason is null or status = 'REJECTED');

update orders
set customer_name = accounts.name
from accounts
where accounts.id = orders.customer_id;

update orders
set restaurant_address = restaurants.address
from restaurants
where restaurants.id = orders.restaurant_id;

alter table orders
    alter column customer_name set not null,
    alter column restaurant_address set not null;
