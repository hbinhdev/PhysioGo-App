import type { MigrationInterface, QueryRunner } from 'typeorm';
export class AdminBookings1797600000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE booking_shifts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "providerId" uuid NOT NULL REFERENCES providers, "specialtyId" uuid NOT NULL REFERENCES specialties, staff varchar NOT NULL, bed varchar NOT NULL, "start" timestamptz NOT NULL,"end" timestamptz NOT NULL,price int NOT NULL CHECK(price>=0),duration int NOT NULL CHECK(duration>0), buffer int NOT NULL CHECK(buffer>=0),closed boolean NOT NULL DEFAULT false,"actorId" uuid NOT NULL REFERENCES users,CHECK("end">"start"));
CREATE INDEX shifts_day ON booking_shifts("providerId","start") WHERE NOT closed;
CREATE TABLE bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "providerId" uuid NOT NULL REFERENCES providers,"specialtyId" uuid NOT NULL REFERENCES specialties,staff varchar NOT NULL,bed varchar NOT NULL,"start" timestamptz NOT NULL,"end" timestamptz NOT NULL,"blockedUntil" timestamptz NOT NULL, price int NOT NULL CHECK(price>=0),"shiftId" uuid NOT NULL REFERENCES booking_shifts,"customerId" uuid NOT NULL REFERENCES users,"actorId" uuid NOT NULL REFERENCES users,"requestId" uuid NOT NULL,"requestHash" varchar NOT NULL,source varchar NOT NULL CHECK(source IN ('ONLINE','COUNTER')),status varchar NOT NULL CHECK(status IN ('CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW')),version int NOT NULL, UNIQUE("actorId","requestId"), CHECK("start"<"end" AND "end"<="blockedUntil"));
CREATE INDEX bookings_day ON bookings("providerId","start");
CREATE TABLE booking_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),"bookingId" uuid NOT NULL REFERENCES bookings,"actorId" uuid NOT NULL REFERENCES users,version int NOT NULL,action varchar NOT NULL,snapshot jsonb NOT NULL,reason varchar,"createdAt" timestamptz NOT NULL DEFAULT now(),UNIQUE("bookingId",version));`);
    for (const field of ['staff', 'bed', '"customerId"']) {
      const scope = field === '"customerId"' ? '' : '"providerId" WITH =,';
      await q.query(
        `ALTER TABLE bookings ADD EXCLUDE USING gist (${scope} ${field} WITH =, tstzrange("start","blockedUntil",'[)') WITH &&) WHERE (status NOT IN ('CANCELLED','NO_SHOW'))`,
      );
    }
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE booking_events, bookings, booking_shifts');
  }
}
