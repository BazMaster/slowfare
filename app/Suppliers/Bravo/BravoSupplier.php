<?php

declare(strict_types=1);

namespace App\Suppliers\Bravo;

use App\Offers\Money;
use App\Offers\SearchCriteria;
use App\Resilience\Deadline;
use App\Suppliers\Contracts\Supplier;
use App\Suppliers\Contracts\SupplierException;
use App\Suppliers\SupplierHttp;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\Response;
use SimpleXMLElement;
use Throwable;

/**
 * XML. Errors arrive with HTTP 200, so the status code alone says nothing.
 */
final readonly class BravoSupplier implements Supplier
{
    public function __construct(private SupplierHttp $http, private BravoMapper $mapper) {}

    public function search(SearchCriteria $criteria, Deadline $deadline): iterable
    {
        $xml = $this->read($this->http->get('/bravo/search.xml', $deadline, [
            'origin' => $criteria->origin,
            'destination' => $criteria->destination,
            'date' => CarbonImmutable::parse($criteria->departureDate)->format('dmY'),
            'pax' => $criteria->adults,
        ]));

        if ($xml->getName() !== 'AvailabilityResponse') {
            throw SupplierException::unavailable();
        }

        yield $this->mapper->offers($xml);
    }

    public function currentPrice(string $supplierOfferId, Deadline $deadline): ?Money
    {
        $xml = $this->read($this->http->get('/bravo/price.xml', $deadline, ['ref' => $supplierOfferId]));

        if ($xml->getName() === 'Error' && (string) $xml['code'] === 'REF_NOT_FOUND') {
            return null;
        }

        if ($xml->getName() !== 'PriceResponse') {
            throw SupplierException::unavailable();
        }

        try {
            return $this->mapper->price($xml);
        } catch (Throwable $e) {
            throw SupplierException::unreadable($e);
        }
    }

    private function read(Response $response): SimpleXMLElement
    {
        try {
            // LIBXML_NONET: a supplier must not be able to make us load other addresses.
            return new SimpleXMLElement($response->body(), LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        } catch (Throwable $e) {
            throw SupplierException::unreadable($e);
        }
    }
}
