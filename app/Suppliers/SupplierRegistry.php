<?php

declare(strict_types=1);

namespace App\Suppliers;

use App\Suppliers\Contracts\Supplier;
use Illuminate\Contracts\Container\Container;
use Illuminate\Http\Client\Factory;
use InvalidArgumentException;

/**
 * Builds suppliers from config/suppliers.php. The rest of the code only uses their keys.
 *
 * @phpstan-type SupplierConfig array{name: string, class: class-string<Supplier>, url: string, timeout: int, workers: int}
 */
final readonly class SupplierRegistry
{
    /** @param array<string, SupplierConfig> $suppliers */
    public function __construct(private Container $container, private array $suppliers) {}

    /** @return list<string> */
    public function keys(): array
    {
        return array_keys($this->suppliers);
    }

    public function has(string $key): bool
    {
        return isset($this->suppliers[$key]);
    }

    /** The name for people. A supplier removed from the config is still readable in old searches. */
    public function name(string $key): string
    {
        return $this->suppliers[$key]['name'] ?? $key;
    }

    public function get(string $key): Supplier
    {
        $config = $this->suppliers[$key] ?? throw new InvalidArgumentException("Unknown supplier [$key].");

        return $this->container->make($config['class'], [
            'http' => new SupplierHttp($this->container->make(Factory::class), $config['url'], $config['timeout']),
        ]);
    }
}
