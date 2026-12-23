<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Demo\SimulatorControl;
use App\Demo\SupplierMode;
use App\Resilience\CircuitBreaker;
use App\Suppliers\SupplierRegistry;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Shows how suppliers are doing, and lets visitors break them.
 */
final readonly class SupplierController
{
    public function __construct(
        private SupplierRegistry $suppliers,
        private SimulatorControl $simulator,
        private CircuitBreaker $breaker,
    ) {}

    public function index(): JsonResponse
    {
        $modes = $this->simulator->modes();

        return new JsonResponse(['data' => array_map(
            fn (string $key): array => $this->describe($key, $modes[$key] ?? null),
            $this->suppliers->keys(),
        )]);
    }

    public function updateMode(Request $request, string $supplier): JsonResponse
    {
        abort_unless($this->suppliers->has($supplier), 404);
        $request->validate(['mode' => ['required', Rule::enum(SupplierMode::class)]]);
        $mode = SupplierMode::from($request->string('mode')->toString());

        try {
            $this->simulator->setMode($supplier, $mode);
        } catch (ConnectionException|RequestException) {
            abort(503, 'The supplier simulator cannot be reached.');
        }

        return new JsonResponse(['data' => $this->describe($supplier, $mode)]);
    }

    /** @return array<string, mixed> */
    private function describe(string $key, ?SupplierMode $mode): array
    {
        return [
            'key' => $key,
            'name' => $this->suppliers->name($key),
            'mode' => $mode->value ?? 'unknown',
            'circuit' => [
                'state' => $this->breaker->state($key)->value,
                'retry_at' => $this->breaker->retryAt($key)?->toIso8601String(),
            ],
        ];
    }
}
