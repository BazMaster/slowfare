<?php

declare(strict_types=1);

namespace App\Suppliers\Contracts;

use RuntimeException;
use Throwable;

/**
 * The only exception a supplier may throw. The message is short and safe to show to visitors.
 */
final class SupplierException extends RuntimeException
{
    private function __construct(string $message, public readonly bool $timedOut, ?Throwable $previous = null)
    {
        parent::__construct($message, previous: $previous);
    }

    public static function unavailable(?Throwable $previous = null): self
    {
        return new self('The supplier answered with an error.', false, $previous);
    }

    public static function unreachable(?Throwable $previous = null): self
    {
        return new self('The supplier could not be reached.', false, $previous);
    }

    public static function timedOut(?Throwable $previous = null): self
    {
        return new self('The supplier did not answer in time.', true, $previous);
    }

    public static function unreadable(?Throwable $previous = null): self
    {
        return new self('The supplier sent an answer that cannot be read.', false, $previous);
    }
}
