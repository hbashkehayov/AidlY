# Claude AI Integration Setup Guide

## Configuration Complete! 🎉

Your AI chatbot is now configured to use **Claude by Anthropic** instead of OpenAI.

## Current Configuration

- **AI Provider**: Anthropic
- **Model**: claude-3-haiku-20240307 (Fast & affordable)
- **Max Tokens**: 1000
- **Temperature**: 0.7

## To Complete Setup

You need to add your Anthropic API key to the `.env` file:

1. **Get an Anthropic API Key**:
   - Visit https://console.anthropic.com/
   - Sign up or log in to your account
   - Navigate to the API Keys section
   - Click "Create Key"
   - Copy your new API key

2. **Add the API Key to your `.env` file**:
   ```bash
   AI_API_KEY=sk-ant-api03-xxxxxxxxxxxxx
   ```
   Replace `your-anthropic-api-key-here` with your actual API key.

3. **Test the Configuration**:
   ```bash
   php test-claude.php
   ```

## Available Claude Models

You can change the model in your `.env` file by updating `AI_MODEL`:

| Model | Description | Best For |
|-------|-------------|----------|
| `claude-3-opus-20240229` | Most capable model | Complex tasks, detailed analysis |
| `claude-3-sonnet-20240229` | Balanced performance | General purpose chat |
| `claude-3-haiku-20240307` | Fastest & most affordable | Quick responses, high volume |
| `claude-2.1` | Previous generation | Legacy support |

## Model Comparison

### Claude 3 Haiku (Currently Selected)
- ✅ Very fast response times
- ✅ Most cost-effective
- ✅ Great for chat applications
- ⚡ ~0.5-1 second response time

### Claude 3 Sonnet
- ✅ More capable than Haiku
- ✅ Better at complex reasoning
- ✅ Still quite fast
- ⚡ ~1-2 second response time

### Claude 3 Opus
- ✅ Most intelligent and capable
- ✅ Best for complex tasks
- ⚠️ Higher cost
- ⚡ ~2-5 second response time

## Customization Options

You can adjust these settings in your `.env` file:

```env
# Change the model
AI_MODEL=claude-3-sonnet-20240229

# Adjust response length (tokens)
AI_MAX_TOKENS=2000

# Adjust creativity (0.0 = focused, 1.0 = creative)
AI_TEMPERATURE=0.5
```

## Testing Your Setup

Once you've added your API key:

1. **Run the test script**:
   ```bash
   php test-claude.php
   ```

2. **Start your application**:
   ```bash
   php artisan serve
   ```

3. **Visit**: http://localhost:8000

4. **Send a test message** to verify Claude is responding

## Troubleshooting

### "Invalid API Key" Error
- Double-check your API key in the `.env` file
- Ensure there are no extra spaces or quotes
- Verify the key starts with `sk-ant-`

### "Rate Limit" Error
- Check your Anthropic account credits
- Consider using a less expensive model (Haiku)
- Implement rate limiting in your application

### "Model Not Found" Error
- Verify you're using a valid model name
- Check for typos in the model name
- Use one of the models listed above

## Cost Considerations

Claude 3 Haiku is the most cost-effective option:
- **Input**: $0.25 per million tokens
- **Output**: $1.25 per million tokens

For comparison, a typical chat message:
- User message: ~20-50 tokens
- AI response: ~100-200 tokens
- **Cost per interaction**: ~$0.0003 (0.03 cents)

## Support

- **Anthropic Documentation**: https://docs.anthropic.com/
- **API Reference**: https://docs.anthropic.com/claude/reference/
- **Console**: https://console.anthropic.com/