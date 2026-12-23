<?php

declare(strict_types=1);

namespace App\Offers;

use InvalidArgumentException;

/**
 * An amount in minor units (cents) with its currency. No floats anywhere.
 */
final readonly class Money
{
    /** Currencies whose minor unit is not 1/100. */
    private const array DECIMALS = ['JPY' => 0, 'ISK' => 0, 'KWD' => 3];

    public function __construct(
        public int $amountMinor,
        public string $currency,
    ) {
        if ($amountMinor < 0) {
            throw new InvalidArgumentException('A price cannot be negative.');
        }

        if (preg_match('/^[A-Z]{3}$/D', $currency) !== 1) {
            throw new InvalidArgumentException("Invalid currency code [$currency].");
        }
    }

    /**
     * Reads a price such as "1259.80" without going through a float.
     */
    public static function fromDecimal(string $amount, string $currency): self
    {
        $decimals = self::DECIMALS[$currency] ?? 2;

        if (preg_match('/^(\d{1,12})(?:\.(\d+))?$/D', $amount, $parts) !== 1) {
            throw new InvalidArgumentException("Invalid price [$amount].");
        }

        $fraction = $parts[2] ?? '';

        if (strlen($fraction) > $decimals) {
            throw new InvalidArgumentException("Price [$amount] is more precise than $currency allows.");
        }

        return new self((int) ($parts[1].str_pad($fraction, $decimals, '0')), $currency);
    }

    /**
     * Reads a whole number that has an implied number of decimals: 25980 with 2 decimals is 259.80.
     */
    public static function fromScaledInteger(string $digits, int $decimals, string $currency): self
    {
        if (preg_match('/^\d{1,15}$/D', $digits) !== 1 || $decimals < 0 || $decimals > 6) {
            throw new InvalidArgumentException("Invalid price [$digits] with [$decimals] decimals.");
        }

        if ($decimals === 0) {
            return self::fromDecimal($digits, $currency);
        }

        $digits = str_pad($digits, $decimals + 1, '0', STR_PAD_LEFT);

        return self::fromDecimal(substr($digits, 0, -$decimals).'.'.substr($digits, -$decimals), $currency);
    }

    public function equals(self $other): bool
    {
        return $this->amountMinor === $other->amountMinor && $this->currency === $other->currency;
    }
}
