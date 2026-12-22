from pydantic_settings import BaseSettings
from pathlib import Path
from typing import List
import json


class Settings(BaseSettings):
    database_url: str
    groq_api_key: str = ""
    cors_origins: str = '["http://localhost:5173"]'
    groq_model: str = "openai/gpt-oss-120b"
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    host: str = "0.0.0.0"
    port: int = 8000
    environment: str = "development"  # "production" on Render
    firebase_project_id: str = ""
    firebase_service_account: str = ""  # file path OR raw JSON string
    hf_api_key: str = ""  # Hugging Face Inference API key

    @property
    def origins(self) -> List[str]:
        return json.loads(self.cors_origins)

    model_config = {"env_file": Path(__file__).resolve().parents[1] / ".env", "env_file_encoding": "utf-8"}


settings = Settings()
