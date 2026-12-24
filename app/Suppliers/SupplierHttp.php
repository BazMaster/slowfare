<?php

declare(strict_types=1);

namespace App\Suppliers;

use App\Resilience\Deadline;
use App\Suppliers\Contracts\SupplierException;
use GuzzleHttp\Exception\ConnectTimeoutException;
use GuzzleHttp\Exception\NetworkTimeoutException;
use GuzzleHttp\Exception\ResponseTimeoutException;
use GuzzleHttp\RequestOptions;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Sleep;
use Throwable;

/**
 * One HTTP client with the same rules for every supplier: a timeout that respects
 * the deadline, a few quick retries for errors, and one kind of exception.
 */
final readonly class SupplierHttp
{
    private const int ATTEMPTS = 3;

    private const int RETRY_DELAY_MS = 200;

    /** Less time is not worth a call. A timeout that rounds to 0 ms would even mean "no timeout" to curl. */
    private const float MIN_SECONDS = 0.05;

    public function __construct(
        private Factory $http,
        private string $baseUrl,
        private int $timeoutSeconds,
    ) {}

    /** @param array<string, string|int> $query */
    public function get(string $path, Deadline $deadline, array $query = []): Response
    {
        return $this->send('GET', $path, $deadline, [RequestOptions::QUERY => $query]);
    }

    /** @param array<string, string|int> $body */
    public function postJson(string $path, Deadline $deadline, array $body): Response
    {
        return $this->send('POST', $path, $deadline, [RequestOptions::JSON => $body]);
    }

    /**
     * Returns any answer below 500. All supplier calls only read data, so repeating them is safe.
     *
     * @param  array<string, mixed>  $options
     */
    private function send(string $method, string $path, Deadline $deadline, array $options): Response
    {
        $lastError = SupplierException::outOfTime();

        for ($attempt = 1; $attempt <= self::ATTEMPTS; $attempt++) {
            $secondsLeft = $deadline->secondsLeft();

            if ($secondsLeft < self::MIN_SECONDS) {
                break;
            }

            try {
                $response = $this->http
                    ->baseUrl($this->baseUrl)
                    ->connectTimeout(2)
                    ->withOptions([RequestOptions::TIMEOUT => min($this->timeoutSeconds, $secondsLeft)])
                    ->send($method, $path, $options);

                if (! $response->serverError()) {
                    return $response;
                }

                $lastError = SupplierException::unavailable($response->toException());
            } catch (ConnectionException|RequestException $e) {
                // A supplier that is too slow once will be too slow again: do not spend the time twice.
                if ($this->isTimeout($e->getPrevious())) {
                    throw $secondsLeft < $this->timeoutSeconds
                        ? SupplierException::outOfTime($e)
                        : SupplierException::timedOut($e);
                }

                $lastError = SupplierException::unreachable($e);
            }

            if ($attempt < self::ATTEMPTS) {
                Sleep::for(self::RETRY_DELAY_MS * $attempt)->milliseconds();
            }
        }

        throw $lastError;
    }

    private function isTimeout(?Throwable $cause): bool
    {
        return $cause instanceof ConnectTimeoutException
            || $cause instanceof NetworkTimeoutException
            || $cause instanceof ResponseTimeoutException;
    }
}
