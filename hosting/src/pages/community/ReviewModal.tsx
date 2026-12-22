import React, { useState } from "react";
import { Btn, Modal, TextArea } from "@/components/redesign/ui";
import { useToast } from "@/context/ToastContext";
import { createReview } from "@/services/reviewApi";
import { fileToDataUrl } from "@/utils/fileHelpers";
import { api } from "@/services/apiClient";

interface ReviewModalProps {
  orderId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({ orderId, onClose, onSuccess }) => {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const { showToast } = useToast();

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        const fileBase64 = await fileToDataUrl(file);
        const response = await api.post<{ url: string }>("/upload/image", {
          fileBase64,
          folder: `foodie/reviews/${orderId}`,
        });
        return response.url;
      });

      const urls = await Promise.all(uploadPromises);
      setImages((prev) => [...prev, ...urls]);
      showToast("Images uploaded successfully");
    } catch (error) {
      console.error("Upload error:", error);
      showToast("Failed to upload images");
    } finally {
      setIsUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (rating === 0) {
      showToast("Select a rating");
      return;
    }

    setIsSubmitting(true);
    try {
      await createReview({ orderId, rating, comment, images });
      showToast("Thank you for your review!");
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Review error:", error);
      showToast("Failed to submit review");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Rate your meal"
      footer={
        <>
          <Btn v="outline" onClick={onClose}>
            Maybe later
          </Btn>
          <Btn v="primary" disabled={isSubmitting || rating === 0} onClick={handleSubmit}>
            {isSubmitting ? "Submitting…" : "Submit review"}
          </Btn>
        </>
      }
    >
      <div className="row" style={{ fontSize: 34, justifyContent: "center" }} id="stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} stars`}
            style={{ background: "none", border: 0, color: "#b68a32", fontSize: 34, cursor: "pointer" }}
            onClick={() => setRating(n)}
          >
            {n <= rating ? "★" : "☆"}
          </button>
        ))}
      </div>
      <TextArea
        label="Your review"
        placeholder="How was your meal?"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <div className="field">
        <label>Photos (optional)</label>
        <input className="input" type="file" multiple accept="image/*" onChange={handleImageUpload} disabled={isUploading} />
        {isUploading ? <small>Uploading…</small> : null}
        {images.length > 0 ? (
          <div className="row wrap">
            {images.map((url, i) => (
              <div key={i} className="food thumb" style={{ backgroundImage: `url(${url})`, position: "relative" }}>
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => removeImage(i)}
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    width: 20,
                    height: 20,
                    borderRadius: "50%",
                    border: 0,
                    background: "var(--red)",
                    color: "#fff",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
};
