<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Offers\SearchCriteria;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StartSearchRequest extends FormRequest
{
    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $airports = array_keys(config()->array('search.airports'));

        return [
            'origin' => ['required', 'string', Rule::in($airports)],
            'destination' => ['required', 'string', Rule::in($airports), 'different:origin'],
            // Yesterday in UTC can still be today for the visitor.
            'departure_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:yesterday', 'before:+1 year'],
            'adults' => ['required', 'integer', 'between:1,9'],
            'skip_cache' => ['boolean'],
        ];
    }

    public function criteria(): SearchCriteria
    {
        return new SearchCriteria(
            $this->string('origin')->toString(),
            $this->string('destination')->toString(),
            $this->string('departure_date')->toString(),
            $this->integer('adults'),
        );
    }
}
