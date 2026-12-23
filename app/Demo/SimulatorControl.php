<?php

declare(strict_types=1);

namespace App\Demo;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;

/**
 * The "break supplier" button. Talks to the simulator only: the search does not know that it exists.
 */
final readonly class SimulatorControl
{
    public function __construct(private Factory $http, private string $baseUrl) {}

    /**
     * Modes by supplier key. Empty when the simulator cannot be reached.
     *
     * @return array<string, SupplierMode>
     */
    public function modes(): array
    {
        try {
            $suppliers = $this->request()->get('/control/suppliers')->throw()->json();
        } catch (ConnectionException|RequestException) {
            return [];
        }

        $modes = [];

        foreach (is_array($suppliers) ? $suppliers : [] as $key => $supplier) {
            $mode = SupplierMode::tryFrom((string) data_get($supplier, 'mode'));

            if ($mode !== null) {
                $modes[(string) $key] = $mode;
            }
        }

        return $modes;
    }

    /**
     * @throws ConnectionException
     * @throws RequestException
     */
    public function setMode(string $supplier, SupplierMode $mode): void
    {
        $this->request()->put("/control/suppliers/$supplier", ['mode' => $mode->value])->throw();
    }

    private function request(): PendingRequest
    {
        return $this->http->baseUrl($this->baseUrl)->connectTimeout(1)->timeout(2);
    }
}
