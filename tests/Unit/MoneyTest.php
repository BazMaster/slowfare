<?php

declare(strict_types=1);

use App\Offers\Money;

it('reads decimal prices as whole minor units', function (string $amount, string $currency, int $expected): void {
    expect(Money::fromDecimal($amount, $currency)->amountMinor)->toBe($expected);
})->with([
    ['259.80', 'EUR', 25980],
    ['259.8', 'EUR', 25980],
    ['259', 'EUR', 25900],
    // (int) (1145.10 * 100) is 114509 with floats.
    ['1145.10', 'EUR', 114510],
    ['0.07', 'EUR', 7],
    ['12000', 'JPY', 12000],
    ['1.234', 'KWD', 1234],
]);

it('refuses prices it cannot read exactly', function (string $amount, string $currency): void {
    Money::fromDecimal($amount, $currency);
})->with([
    ['1,259.80', 'EUR'], ['259.805', 'EUR'], ['-5.00', 'EUR'], ['', 'EUR'], ['1e3', 'EUR'], ['12.5', 'JPY'], ['1.00', 'euro'],
])->throws(InvalidArgumentException::class);

it('reads whole numbers with implied decimals', function (string $digits, int $decimals, int $expected): void {
    expect(Money::fromScaledInteger($digits, $decimals, 'EUR')->amountMinor)->toBe($expected);
})->with([['25980', 2, 25980], ['5', 2, 5], ['2598', 1, 25980], ['259', 0, 25900]]);

it('compares amount and currency', function (): void {
    expect(new Money(100, 'EUR')->equals(new Money(100, 'EUR')))->toBeTrue()
        ->and(new Money(100, 'EUR')->equals(new Money(101, 'EUR')))->toBeFalse()
        ->and(new Money(100, 'EUR')->equals(new Money(100, 'USD')))->toBeFalse();
});
