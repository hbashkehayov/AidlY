<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class SupabaseService
{
    protected $baseUrl;
    protected $anonKey;
    protected $serviceRoleKey;

    public function __construct()
    {
        $this->baseUrl = config('services.supabase.url');
        $this->anonKey = config('services.supabase.anon_key');
        $this->serviceRoleKey = config('services.supabase.service_role_key');
    }

    /**
     * Get HTTP client with anon key authorization
     */
    protected function getAnonClient()
    {
        return Http::withHeaders([
            'apikey' => $this->anonKey,
            'Authorization' => 'Bearer ' . $this->anonKey,
            'Content-Type' => 'application/json',
        ]);
    }

    /**
     * Get HTTP client with service role authorization
     */
    protected function getServiceClient()
    {
        return Http::withHeaders([
            'apikey' => $this->serviceRoleKey,
            'Authorization' => 'Bearer ' . $this->serviceRoleKey,
            'Content-Type' => 'application/json',
        ]);
    }

    /**
     * Insert data into a table
     */
    public function insert(string $table, array $data, bool $useServiceRole = false)
    {
        $client = $useServiceRole ? $this->getServiceClient() : $this->getAnonClient();
        
        return $client->post("{$this->baseUrl}/rest/v1/{$table}", $data);
    }

    /**
     * Select data from a table
     */
    public function select(string $table, string $select = '*', array $filters = [], bool $useServiceRole = false)
    {
        $client = $useServiceRole ? $this->getServiceClient() : $this->getAnonClient();
        
        $query = http_build_query(array_merge(['select' => $select], $filters));
        
        return $client->get("{$this->baseUrl}/rest/v1/{$table}?{$query}");
    }

    /**
     * Update data in a table
     */
    public function update(string $table, array $data, array $filters = [], bool $useServiceRole = false)
    {
        $client = $useServiceRole ? $this->getServiceClient() : $this->getAnonClient();
        
        $query = http_build_query($filters);
        
        return $client->patch("{$this->baseUrl}/rest/v1/{$table}?{$query}", $data);
    }

    /**
     * Delete data from a table
     */
    public function delete(string $table, array $filters = [], bool $useServiceRole = false)
    {
        $client = $useServiceRole ? $this->getServiceClient() : $this->getAnonClient();
        
        $query = http_build_query($filters);
        
        return $client->delete("{$this->baseUrl}/rest/v1/{$table}?{$query}");
    }

    /**
     * Call a Supabase function
     */
    public function callFunction(string $functionName, array $data = [], bool $useServiceRole = false)
    {
        $client = $useServiceRole ? $this->getServiceClient() : $this->getAnonClient();
        
        return $client->post("{$this->baseUrl}/functions/v1/{$functionName}", $data);
    }

    /**
     * Authenticate user
     */
    public function signIn(string $email, string $password)
    {
        return Http::withHeaders([
            'apikey' => $this->anonKey,
            'Content-Type' => 'application/json',
        ])->post("{$this->baseUrl}/auth/v1/token?grant_type=password", [
            'email' => $email,
            'password' => $password,
        ]);
    }

    /**
     * Sign up user
     */
    public function signUp(string $email, string $password, array $data = [])
    {
        return Http::withHeaders([
            'apikey' => $this->anonKey,
            'Content-Type' => 'application/json',
        ])->post("{$this->baseUrl}/auth/v1/signup", [
            'email' => $email,
            'password' => $password,
            'data' => $data,
        ]);
    }
}