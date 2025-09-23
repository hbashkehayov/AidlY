# AI Chatbot with Laravel and Supabase

A modern AI chatbot application built with Laravel (PHP), Supabase (PostgreSQL), and Vite (for frontend assets).

## Features

- Real-time chat interface
- Persistent conversation history via Supabase
- Responsive design with Tailwind CSS
- RESTful API for chat functionality
- Session-based conversation tracking

## Prerequisites

- PHP 8.2+ with required extensions
- Composer
- Node.js 18+ and npm
- A Supabase account and project

## Environment Setup

### 1. Clone and Install Dependencies

```bash
# Laravel dependencies
composer install

# Node.js dependencies
npm install
```

### 2. Configure Environment Variables

Copy the `.env.example` to `.env` and update the following variables:

```env
# Supabase Configuration
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Vite Frontend Configuration
VITE_SUPABASE_URL="${SUPABASE_URL}"
VITE_SUPABASE_ANON_KEY="${SUPABASE_ANON_KEY}"
```

### 3. Set Up Supabase Database

1. Create a new project in Supabase
2. Go to the SQL Editor in your Supabase dashboard
3. Run the SQL script located at `database/supabase_schema.sql`
4. This will create the necessary tables and policies

### 4. Generate Application Key

```bash
php artisan key:generate
```

## Running the Application

### Development Mode

1. Start the Laravel development server:
```bash
php artisan serve
```

2. In a separate terminal, start the Vite development server:
```bash
npm run dev
```

3. Visit `http://localhost:8000` to access the chatbot

### Production Build

1. Build the frontend assets:
```bash
npm run build
```

2. Configure your web server to serve the Laravel application

## API Endpoints

### POST `/api/chat`
Send a message to the chatbot.

**Request:**
```json
{
    "message": "Hello, how are you?",
    "session_id": "optional-session-id"
}
```

**Response:**
```json
{
    "success": true,
    "response": "Hello! Nice to meet you. How can I assist you today?",
    "session_id": "chat_1692345678_abc123"
}
```

### GET `/api/chat/history`
Get chat history for a session.

**Query Parameters:**
- `session_id`: The session ID to retrieve history for

**Response:**
```json
{
    "success": true,
    "messages": [
        {
            "id": 1,
            "session_id": "chat_123",
            "message": "Hello",
            "role": "user",
            "created_at": "2023-08-18T10:30:00Z"
        }
    ]
}
```

## Project Structure

```
ai-chatbot/
├── app/
│   ├── Http/Controllers/
│   │   └── ChatbotController.php      # Main chatbot API controller
│   └── Services/
│       └── SupabaseService.php        # Supabase integration service
├── config/
│   └── services.php                   # Updated with Supabase config
├── database/
│   └── supabase_schema.sql           # Database schema for Supabase
├── resources/
│   ├── js/
│   │   └── lib/
│   │       └── supabase.js           # Frontend Supabase client
│   └── views/
│       └── chatbot.blade.php         # Main chat interface
└── routes/
    └── web.php                       # Application routes
```

## Customization

### Integrating AI Services

The current implementation uses placeholder responses. To integrate with real AI services:

1. **OpenAI Integration:**
   ```bash
   composer require openai/client
   ```

2. **Update the `generateResponse` method in `ChatbotController.php`:**
   ```php
   private function generateResponse(string $message): string
   {
       $client = new OpenAI\Client(['api_key' => env('OPENAI_API_KEY')]);
       
       $response = $client->chat()->create([
           'model' => 'gpt-3.5-turbo',
           'messages' => [['role' => 'user', 'content' => $message]],
       ]);
       
       return $response->choices[0]->message->content;
   }
   ```

3. **Add to your `.env`:**
   ```env
   OPENAI_API_KEY=your-openai-api-key
   ```

### Styling Customization

The frontend uses Tailwind CSS. You can customize the appearance by:

1. Modifying the classes in `resources/views/chatbot.blade.php`
2. Adding custom CSS in `resources/css/app.css`
3. Rebuilding assets with `npm run build`

## Supabase Configuration

### Required Tables

The application requires a `chat_messages` table with the following structure:

```sql
CREATE TABLE chat_messages (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Security

The current setup uses Row Level Security (RLS) policies that allow anonymous access for demonstration purposes. For production:

1. Enable proper authentication
2. Update RLS policies to restrict access based on user authentication
3. Use the service role key only for server-side operations

## Troubleshooting

### Common Issues

1. **CORS Errors:**
   - Ensure your Supabase project allows requests from your domain
   - Update the allowed origins in your Supabase project settings

2. **Connection Errors:**
   - Verify your Supabase URL and API keys are correct
   - Check that your Supabase project is not paused (free tier limitation)

3. **Missing Dependencies:**
   ```bash
   composer install
   npm install
   ```

4. **Permission Errors:**
   - Make sure your Laravel storage and cache directories are writable
   - Check that the database schema was created correctly in Supabase

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).

## Support

For issues and questions:

1. Check the troubleshooting section above
2. Review the [Laravel documentation](https://laravel.com/docs)
3. Check the [Supabase documentation](https://supabase.com/docs)
4. Open an issue in the repository

## Next Steps

1. **Add Authentication:** Implement user registration and login
2. **Enhance AI Integration:** Connect with OpenAI, Claude, or other AI providers
3. **Add File Uploads:** Allow users to upload documents for AI analysis
4. **Implement Caching:** Add Redis for better performance
5. **Add Tests:** Write unit and feature tests
6. **Deploy:** Set up production deployment with Docker or cloud services