<?php

declare(strict_types=1);

use App\Models\Search;
use App\Models\StoredOffer;
use App\Offers\Money;
use App\Suppliers\Contracts\SupplierException;
use Tests\Fakes\FakeSupplier;

beforeEach(function (): void {
    $this->supplier = new FakeSupplier('one', ['a' => 10000]);
    useSuppliers($this->supplier);
    $search = $this->postJson('/api/searches', searchInput())->json('data');
    $this->searchId = $search['id'];
    $this->select = fn (int $expected) => $this->postJson("/api/offers/{$search['offers'][0]['id']}/select", ['expected_amount_minor' => $expected]);
});

it('confirms an offer when the price is still the same', function (): void {
    $this->supplier->currentPrice = new Money(10000, 'EUR');

    ($this->select)(10000)->assertOk()
        ->assertJsonPath('data.status', 'confirmed')
        ->assertJsonPath('data.previous_price', null);
});

it('asks the visitor to accept a changed price first', function (): void {
    $this->supplier->currentPrice = new Money(10500, 'EUR');

    ($this->select)(10000)
        ->assertJsonPath('data.status', 'price_changed')
        ->assertJsonPath('data.previous_price.amount_minor', 10000)
        ->assertJsonPath('data.offer.price.amount_minor', 10500);
    ($this->select)(10500)->assertJsonPath('data.status', 'confirmed');
});

it('shows a changed price to everybody who looks at this search', function (): void {
    $version = Search::query()->findOrFail($this->searchId)->version;
    $this->supplier->currentPrice = new Money(10500, 'EUR');
    ($this->select)(10000);

    $this->getJson("/api/searches/$this->searchId")
        ->assertJsonPath('data.version', $version + 1)
        ->assertJsonPath('data.offers.0.price.amount_minor', 10500);
});

it('never confirms without an answer from the supplier', function (Money|SupplierException|null $answer, string $status): void {
    $this->supplier->currentPrice = $answer;

    ($this->select)(10000)->assertOk()
        ->assertJsonPath('data.status', $status)
        ->assertJsonPath('data.offer.price.amount_minor', 10000);
})->with([
    'sold out' => [null, 'unavailable'],
    'no answer' => [fn () => SupplierException::timedOut(), 'check_failed'],
    'other currency' => [fn () => new Money(10000, 'USD'), 'check_failed'],
]);

it('saves the checked price even if a refresh changed it meanwhile', function (): void {
    $this->supplier->currentPrice = new Money(10000, 'EUR');
    $this->supplier->duringPriceCheck = fn () => StoredOffer::query()->update(['amount_minor' => 11000]);

    ($this->select)(10000)->assertJsonPath('data.status', 'confirmed');

    expect(StoredOffer::query()->sole()->amount_minor)->toBe(10000);
});

it('does not confirm an offer that a refresh removed meanwhile', function (): void {
    $this->supplier->currentPrice = new Money(10000, 'EUR');
    $this->supplier->duringPriceCheck = fn () => StoredOffer::query()->delete();

    ($this->select)(10000)->assertOk()->assertJsonPath('data.status', 'unavailable');
});

it('needs the price the visitor saw', function (): void {
    $id = Search::query()->sole()->offers->sole()->id;

    $this->postJson("/api/offers/$id/select")->assertUnprocessable();
});

describe('one flight from two suppliers', function (): void {
    beforeEach(function (): void {
        $this->cheap = new FakeSupplier('cheap', ['a' => 10000]);
        $this->other = new FakeSupplier('other', ['b' => 12000]);
        useSuppliers($this->cheap, $this->other);
        $this->search = $this->postJson('/api/searches', searchInput(['adults' => 1]))->json('data');
        $this->offers = fn (): array => $this->getJson("/api/searches/{$this->search['id']}")->json('data.offers');
    });

    it('gives both offers the same flight key and keeps their own prices', function (): void {
        $offers = ($this->offers)();

        expect(array_column($offers, 'supplier'))->toBe(['cheap', 'other'])
            ->and($offers[0]['flight_key'])->toBe('VL100_LIS_2027-03-14T08:15:00Z_BER_2027-03-14T11:35:00Z')
            ->and($offers[1]['flight_key'])->toBe($offers[0]['flight_key']);
    });

    it('removes a sold out offer for everybody and keeps the one of the other supplier', function (): void {
        [$cheap, $other] = ($this->offers)();
        $version = Search::query()->findOrFail($this->search['id'])->version;

        $this->postJson("/api/offers/{$cheap['id']}/select", ['expected_amount_minor' => 10000])
            ->assertJsonPath('data.status', 'unavailable')
            ->assertJsonPath('data.offer.id', $cheap['id']);

        expect(($this->offers)())->toEqual([$other])
            ->and(Search::query()->findOrFail($this->search['id'])->version)->toBe($version + 1);

        $this->other->currentPrice = new Money(12000, 'EUR');
        $this->postJson("/api/offers/{$other['id']}/select", ['expected_amount_minor' => 12000])
            ->assertJsonPath('data.status', 'confirmed');
    });

    it('asks only the supplier of the chosen offer and changes only its price', function (): void {
        [$cheap, $other] = ($this->offers)();
        $this->cheap->currentPrice = new Money(13000, 'EUR');
        $this->other->duringPriceCheck = fn () => throw new LogicException('Nobody asked for this offer.');

        $this->postJson("/api/offers/{$cheap['id']}/select", ['expected_amount_minor' => 10000])
            ->assertJsonPath('data.status', 'price_changed');

        expect(array_column(array_column(($this->offers)(), 'price'), 'amount_minor'))->toBe([12000, 13000])
            ->and(($this->offers)()[0]['id'])->toBe($other['id']);
    });

    it('keeps an offer when its supplier only failed to answer', function (): void {
        [$cheap] = ($this->offers)();
        $this->cheap->currentPrice = SupplierException::timedOut();

        $this->postJson("/api/offers/{$cheap['id']}/select", ['expected_amount_minor' => 10000])
            ->assertJsonPath('data.status', 'check_failed');

        expect(($this->offers)())->toHaveCount(2);
    });
});
