<?php

declare(strict_types=1);

use App\Models\Search;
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

it('needs the price the visitor saw', function (): void {
    $id = Search::query()->sole()->offers->sole()->id;

    $this->postJson("/api/offers/$id/select")->assertUnprocessable();
});
